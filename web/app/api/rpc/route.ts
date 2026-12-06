// OPTIONAL server-side RPC proxy — keeps paid RPC keys off the client.
// Configure server-only RPC_URL_<chainId> env vars, then point chains.ts at /api/rpc?chainId=...
// instead of the public NEXT_PUBLIC_RPC_URL_* values. Disabled by default (no env ⇒ 501).
//
// RPC_URL_<chainId>_FALLBACK (optional) is a reserve endpoint: the request goes there when the primary
// is out of requests or unreachable — HTTP 402/429/5xx, a JSON-RPC limit error, or a network error.
// A revert or any other answer from a working node is passed through as is (task_022).
import { NextResponse } from "next/server";

const CHAINS = ["1", "8453", "42161", "130", "1301"] as const;
const SERVER_RPC: Record<string, string | undefined> = Object.fromEntries(CHAINS.map((id) => [id, process.env[`RPC_URL_${id}`]]));
const RESERVE_RPC: Record<string, string | undefined> = Object.fromEntries(
  CHAINS.map((id) => [id, process.env[`RPC_URL_${id}_FALLBACK`] || undefined]),
);

const LIMIT_TEXT = /rate.?limit|limit exceeded|exceeded .*(limit|quota|credits|capacity)|too many requests|request limit|out of (credits|requests)|daily (request|credit)/i;

type Upstream = { status: number; data: string };

/** True when the answer means "this provider cannot serve you now", not "your call failed". */
function providerExhausted(r: Upstream): boolean {
  if (r.status === 402 || r.status === 429 || r.status >= 500) return true;
  let parsed: unknown;
  try {
    parsed = JSON.parse(r.data);
  } catch {
    return false;
  }
  return (Array.isArray(parsed) ? parsed : [parsed]).some((m) => {
    const err = (m as { error?: { code?: number; message?: string } })?.error;
    if (!err) return false;
    const msg = String(err.message ?? "");
    // A revert reason can say anything, "limit exceeded" included: the contract talks, not the node.
    if (err.code === 3 || /revert/i.test(msg)) return false;
    return err.code === -32005 || err.code === 429 || LIMIT_TEXT.test(msg);
  });
}

async function forward(url: string, body: string): Promise<Upstream> {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body });
  return { status: res.status, data: await res.text() };
}

const hostOf = (url: string) => {
  try {
    return new URL(url).hostname;
  } catch {
    return "upstream";
  }
};

export async function POST(req: Request) {
  const { searchParams } = new URL(req.url);
  const chainId = searchParams.get("chainId") ?? "";
  const upstream = SERVER_RPC[chainId];
  if (!upstream) {
    return NextResponse.json({ error: `No server RPC configured for chain ${chainId}` }, { status: 501 });
  }
  const body = await req.text();
  const reserve = RESERVE_RPC[chainId];
  let out: Upstream;
  try {
    out = await forward(upstream, body);
    if (reserve && reserve !== upstream && providerExhausted(out)) {
      // Host only: the path carries the key.
      console.warn(`[rpc] ${chainId} ${hostOf(upstream)} → reserve ${hostOf(reserve)} (HTTP ${out.status})`);
      out = await forward(reserve, body);
    }
  } catch (e) {
    if (!reserve || reserve === upstream) throw e;
    console.warn(`[rpc] ${chainId} ${hostOf(upstream)} → reserve ${hostOf(reserve)} (${(e as Error).name})`);
    out = await forward(reserve, body);
  }
  return new NextResponse(out.data, { status: out.status, headers: { "content-type": "application/json" } });
}
