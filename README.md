# Itera — интерактивный лендинг веб-студии

Одностраничный сайт на чистых HTML, CSS и JavaScript. Без сборки и фреймворков: контент и вся анимация — в трёх файлах, приём заявок — в двух серверных функциях из папки `api/`.

## Локальный запуск

```bash
npm run dev          # http://localhost:4173 (+ /api/lead, /api/pagespeed)
```

`tools/dev-server.mjs` — сервер без зависимостей: отдаёт статику и монтирует функции из `api/`, поэтому форма и сканер работают локально так же, как на Vercel. Без переменных окружения заявка печатается в консоль (демо-режим).

Альтернатива без Node:

```bash
python3 -m http.server 4173 --bind 0.0.0.0
```

В этом режиме `/api/lead` недоступен — форма честно перейдёт в режим «продублировать в Telegram» (текст копируется в буфер, открывается чат).

## Что внутри

| Файл | Назначение |
| --- | --- |
| `index.html` | Все 8 блоков лендинга, семантическая разметка, ARIA-атрибуты |
| `styles.css` | Дизайн-система, адаптив 360 → 2560 px, все состояния интерфейса |
| `script.js` | Сплит «Рентген», магнитные кнопки, spotlight, скролл-таймлайн, генератор оффера, калькулятор, сканер, форма |
| `api/lead.js` | Приём заявки → Telegram Bot API / вебхук |
| `api/pagespeed.js` | Реальный сканер через Google PageSpeed Insights (опционально) |
| `tools/dev-server.mjs` | Локальный сервер со статикой и API |
| `privacy.html`, `404.html` | Политика конфиденциальности и страница ошибки |
| `vercel.json`, `.env.example` | Деплой и список переменных окружения |

## Публикация

- **Vercel:** импортируйте репозиторий, framework preset — `Other`, build command пустой, output — `.` Функции из `api/` подхватятся автоматически.
- **Netlify / GitHub Pages / любой статический хостинг:** работает и без функций; форма останется в режиме «продублировать в Telegram». Для полноценной отправки перенесите `api/lead.js` в Netlify Functions / Cloudflare Worker или укажите свой endpoint в `data-endpoint` у формы.

Перед публикацией на своём домене обновите canonical, Open Graph URL, `robots.txt` и `sitemap.xml`, если домен отличается от `itera-digital.ru`.

## Подключение Telegram-бота для заявок

1. **Создайте бота.** В Telegram откройте [@BotFather](https://t.me/BotFather) → `/newbot` → имя и юзернейм. Получите токен вида `123456789:AAE...`.
2. **Узнайте chat_id.** Напишите своему боту любое сообщение (или добавьте его в рабочую группу и упомяните), затем откройте:
   `https://api.telegram.org/bot<ТОКЕН>/getUpdates` → поле `result[0].message.chat.id`. Для групп id отрицательный (`-1001234567890`).
3. **Пропишите переменные** в Vercel → Project → Settings → Environment Variables (или в локальный `.env`):

   ```
   TELEGRAM_BOT_TOKEN=123456789:AAE...
   TELEGRAM_CHAT_ID=123456789
   # необязательно: второй адрес доставки — CRM, Google Sheet, n8n, Make
   LEAD_WEBHOOK_URL=https://example.com/hooks/itera-lead
   # необязательно: ограничить CORS
   ALLOWED_ORIGIN=https://itera-digital.ru
   ```

4. **Проверьте.** Отправьте форму на сайте — в чат придёт сообщение с именем, контактом, задачей и данными из интерактива (расчёт калькулятора, выбранная услуга, подбор квиза).

Как это устроено в `api/lead.js`: валидация → очистка полей → формирование HTML-сообщения → отправка в `sendMessage` и/или на `LEAD_WEBHOOK_URL` → `{ ok: true }`. Фронтенд на успешный ответ показывает экран «Заявка передана» с чек-галочкой и сводкой; на ошибку или отсутствие endpoint — предлагает одним нажатием продублировать заявку в Telegram (текст копируется в буфер).

> Альтернатива без своего сервера: замените `data-endpoint="/api/lead"` у формы на URL сервиса приёма форм (Formspree, Getform, Make-вебхук). Ответ должен быть `2xx`.

## Реальный сканер сайтов (PageSpeed Insights)

1. В [Google Cloud Console](https://console.cloud.google.com/) включите **PageSpeed Insights API** и создайте API-ключ.
2. Добавьте `PAGESPEED_API_KEY` в переменные окружения.
3. Эндпоинт уже готов: `GET /api/pagespeed?url=example.ru` возвращает `performance`, метрики LCP/FCP/CLS/TBT и до 4 возможностей для ускорения.

Чтобы кнопка «Проверить URL» использовала реальные данные, замените локальный эвристический блок в `script.js` (ищите комментарий `express URL scan`) на:

```js
const res = await fetch(`/api/pagespeed?url=${encodeURIComponent(raw)}`);
const report = await res.json();
if (report.ok) {
  scanList.innerHTML = [
    `<li class="${report.https ? '' : 'is-warn'}">HTTPS: ${report.https ? 'настроен' : 'отсутствует'}</li>`,
    `<li class="${report.performance >= 80 ? '' : 'is-warn'}">PageSpeed (mobile): ${report.performance}/100</li>`,
    ...report.metrics.map((m) => `<li>${m.label}: ${m.value}</li>`)
  ].join('');
}
```

Без ключа API тоже работает — с меньшими лимитами Google.

## Контакты

`hello@itera-digital.ru` указан в `index.html`, `privacy.html` и `script.js`; Telegram-юзернейм — в константе `TELEGRAM_USER` в начале `script.js`. Перед публикацией проверьте, что ящик и аккаунт настроены.
