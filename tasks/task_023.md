# task_023 — unilaunch ↔ envelop.is: ссылка, publisher, llms.txt, description

Статус: бэклог (заведено 2026-12-08 по перезапуску лендинга envelop.is, niftsy-landing #105–#108).

## Симптом
- envelop.is теперь показывает Unilaunch как продукт Envelop (блок Products, FAQ, JSON-LD
  `SoftwareApplication` `@id: https://unilaunch.envelop.is/#app` с `publisher` →
  `https://envelop.is/#organization`). Обратной ссылки нет: ни в футере, ни в JSON-LD
  (`web/app/layout.tsx`, `jsonLd`).
- Футер называет сайт «TokenLaunchHook Studio — a Uniswap v4 fair-launch hook demo», а envelop.is
  подаёт Unilaunch как живой продукт на Ethereum и Unichain.
- `https://unilaunch.envelop.is/llms.txt` → 404 (Next отдаёт страницу с конфликтующими
  `robots noindex` и `index, follow` и canonical на `/llms.txt`). Аудит seo-web-ops 2026-12-08.
- `SITE_DESCRIPTION` (`web/lib/config/site.ts`) ~260 символов; в выдаче обрежется на ~155.

## Что сделать
1. Футер: ссылка «by Envelop» → `https://envelop.is/?utm_source=unilaunch&utm_medium=referral`.
   Слово «demo» — по решению владельца (на envelop.is Unilaunch показан как продукт).
2. `jsonLd`: `publisher: { "@type": "Organization", "@id": "https://envelop.is/#organization", "name": "Envelop", "url": "https://envelop.is/" }`,
   `"@id": "https://unilaunch.envelop.is/#app"`.
3. `web/public/llms.txt` (статический файл, `text/plain`): что такое Unilaunch, правила запуска
   (anti-snipe, налог через dynamic LP fee, локап, whitelist), сети, адреса контрактов из README,
   ссылки на `/launch`, `/governance`, GitHub и envelop.is. Проверить, что маршрут не перехватывается.
4. `SITE_DESCRIPTION` ≤ 160 символов; длинный текст — в тело страницы.

## Критерий
- `curl -s -o /dev/null -w '%{http_code} %{content_type}' https://unilaunch.envelop.is/llms.txt` → `200 text/plain`.
- В футере и JSON-LD есть envelop.is; validator.schema.org без ошибок.
- `<meta name="description">` ≤ 160 символов.
