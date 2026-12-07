/**
 * Vercel / Node serverless endpoint for Itera lead form.
 *
 * POST /api/lead  { name, contact, site, task, consent, context[], page, sentAt }
 *
 * Required environment variables:
 *   TELEGRAM_BOT_TOKEN  — token from @BotFather
 *   TELEGRAM_CHAT_ID    — your chat or group id (see README)
 *
 * Optional:
 *   LEAD_WEBHOOK_URL    — extra destination (CRM, Google Sheet webhook, n8n ...)
 *   ALLOWED_ORIGIN      — restrict CORS, e.g. https://itera-digital.ru
 */

const LIMITS = { name: 80, contact: 100, site: 180, task: 120, page: 300 };

const clean = (value, max) => String(value ?? '').trim().slice(0, max);

const escapeHtml = (value) => String(value)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;');

module.exports = async function handler(req, res) {
  const allowedOrigin = process.env.ALLOWED_ORIGIN || '*';
  res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method not allowed' });
    return;
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch (_) {
      res.status(400).json({ ok: false, error: 'Invalid JSON' });
      return;
    }
  }
  if (!body || typeof body !== 'object') {
    res.status(400).json({ ok: false, error: 'Empty payload' });
    return;
  }

  const name = clean(body.name, LIMITS.name);
  const contact = clean(body.contact, LIMITS.contact);
  const site = clean(body.site, LIMITS.site);
  const task = clean(body.task, LIMITS.task);
  const page = clean(body.page, LIMITS.page);
  const consent = body.consent === true;
  const context = Array.isArray(body.context)
    ? body.context.slice(0, 6).map((item) => clean(item, 220))
    : [];

  if (name.length < 2 || contact.length < 5 || site.length < 2 || !task || !consent) {
    res.status(422).json({ ok: false, error: 'Validation failed' });
    return;
  }

  const receivedAt = new Date().toLocaleString('ru-RU', { timeZone: 'Europe/Moscow' });
  const lines = [
    '<b>Новая заявка — itera-digital.ru</b>',
    '',
    `<b>Имя:</b> ${escapeHtml(name)}`,
    `<b>Контакт:</b> ${escapeHtml(contact)}`,
    `<b>Сайт / ниша:</b> ${escapeHtml(site)}`,
    `<b>Задача:</b> ${escapeHtml(task)}`
  ];
  if (context.length) {
    lines.push('', '<b>Из интерактива:</b>');
    context.forEach((item) => lines.push(`• ${escapeHtml(item)}`));
  }
  lines.push('', `<i>${escapeHtml(receivedAt)} МСК</i>`);
  if (page) lines.push(`<i>${escapeHtml(page)}</i>`);

  const text = lines.join('\n');
  const tasks = [];

  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (token && chatId) {
    tasks.push(fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: 'HTML',
        disable_web_page_preview: true
      })
    }).then(async (response) => {
      if (!response.ok) throw new Error(`Telegram ${response.status}`);
      return true;
    }));
  }

  if (process.env.LEAD_WEBHOOK_URL) {
    tasks.push(fetch(process.env.LEAD_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, contact, site, task, context, page, receivedAt })
    }).then((response) => response.ok));
  }

  if (!tasks.length) {
    res.status(503).json({ ok: false, error: 'No delivery channel configured' });
    return;
  }

  try {
    const results = await Promise.allSettled(tasks);
    const delivered = results.some((result) => result.status === 'fulfilled' && result.value);
    if (!delivered) {
      res.status(502).json({ ok: false, error: 'Delivery failed' });
      return;
    }
    res.status(200).json({ ok: true });
  } catch (_) {
    res.status(502).json({ ok: false, error: 'Delivery failed' });
  }
};
