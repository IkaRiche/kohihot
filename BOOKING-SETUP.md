# Настройка деплоя и бэкенда бронирования

Репозиторий: https://github.com/IkaRiche/kohihot
Файлы сайта уже загружены. Осталось выполнить несколько ручных шагов на стороне Cloudflare и GitHub.

## 1. Секреты для GitHub Actions

GitHub Actions (`.github/workflows/deploy.yml`) деплоит сайт на Cloudflare Pages при каждом push в `main`. Нужно добавить два секрета:

1. Откройте `https://github.com/IkaRiche/kohihot/settings/secrets/actions`
2. Нажмите **New repository secret** и добавьте:
   - `CLOUDFLARE_API_TOKEN` — токен Cloudflare API с правами на Pages (можно использовать тот же, что у `kohi-group.com`, либо создать новый в Cloudflare Dashboard → My Profile → API Tokens → Edit Cloudflare Workers/Pages template).
   - `CLOUDFLARE_ACCOUNT_ID` — ID аккаунта Cloudflare (виден в Dashboard, в правой панели любого сайта/проекта).

## 2. Первый деплой Pages-проекта

Первый деплой можно запустить локально или через GitHub Actions. Если проекта `kohihot-com` ещё нет в Cloudflare Pages, самый простой способ создать его — вручную через Dashboard:

1. Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git
2. Выберите репозиторий `IkaRiche/kohihot`
3. Build settings: Framework preset — **None**, Build command — оставить пустым, Build output directory — `/` (корень)
4. Deploy

После этого проект `kohihot-com` появится в Cloudflare, и последующие пуши в `main` будут деплоиться автоматически через GitHub Actions workflow (`wrangler pages deploy`).

## 3. База данных D1 для бронирований

```bash
wrangler d1 create kohihot-bookings
```

Скопируйте `database_id` из вывода команды и вставьте его в `wrangler.toml` вместо `REPLACE_WITH_YOUR_D1_DATABASE_ID`:

```toml
[[d1_databases]]
binding = "DB"
database_name = "kohihot-bookings"
database_id = "ваш-реальный-id"
```

Затем примените схему:

```bash
wrangler d1 execute kohihot-bookings --remote --file=./schema.sql
```

Закоммитьте изменённый `wrangler.toml` и запушьте в `main`.

## 4. Переменная окружения ADMIN_TOKEN

`functions/api/bookings.js` использует `ADMIN_TOKEN` для защиты просмотра списка заявок. Задайте его в Cloudflare Pages:

Dashboard → Workers & Pages → kohihot-com → Settings → Environment variables → Production → Add variable:
- `ADMIN_TOKEN` = любое сложное секретное значение

## 5. Привязка домена kohihot.com

Dashboard → Workers & Pages → kohihot-com → Custom domains → Set up a custom domain → введите `kohihot.com` (и при желании `www.kohihot.com`). Если домен уже привязан к аккаунту Cloudflare как зона — DNS настроится автоматически.

## Итог

После выполнения пунктов 1–5 сайт будет доступен на `kohihot.com` (немецкая версия по умолчанию, русская — на `/ru`), с рабочей формой бронирования, сохраняющей заявки в D1.
