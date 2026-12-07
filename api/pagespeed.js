/**
 * Optional real scanner endpoint for the "Проверить URL" button.
 * Proxies Google PageSpeed Insights (mobile) and returns a compact verdict.
 *
 * GET /api/pagespeed?url=example.ru
 *
 * Environment variables:
 *   PAGESPEED_API_KEY — free key from Google Cloud Console (optional but recommended)
 *
 * Attach it in script.js instead of the local heuristic:
 *   const res = await fetch(`/api/pagespeed?url=${encodeURIComponent(raw)}`);
 */

const cleanUrl = (raw) => {
  if (!raw) return null;
  let value = String(raw).trim();
  if (!/^https?:\/\//i.test(value)) value = `https://${value}`;
  try {
    const parsed = new URL(value);
    if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(parsed.hostname)) return null;
    return parsed.toString();
  } catch (_) {
    return null;
  }
};

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=600, stale-while-revalidate=300');

  const target = cleanUrl(req.query?.url);
  if (!target) {
    res.status(400).json({ ok: false, error: 'Provide a valid url query parameter' });
    return;
  }

  const endpoint = new URL('https://www.googleapis.com/pagespeedonline/v5/runPagespeed');
  endpoint.searchParams.set('url', target);
  endpoint.searchParams.set('strategy', 'mobile');
  endpoint.searchParams.set('category', 'performance');
  if (process.env.PAGESPEED_API_KEY) {
    endpoint.searchParams.set('key', process.env.PAGESPEED_API_KEY);
  }

  try {
    const response = await fetch(endpoint, { headers: { Accept: 'application/json' } });
    if (!response.ok) {
      res.status(502).json({ ok: false, error: `PageSpeed ${response.status}` });
      return;
    }

    const data = await response.json();
    const lighthouse = data.lighthouseResult || {};
    const categories = lighthouse.categories || {};
    const audits = lighthouse.audits || {};
    const performance = Math.round((categories.performance?.score ?? 0) * 100);

    const metric = (id, label, unit = '') => ({
      label,
      value: audits[id]?.displayValue || '—',
      unit,
      score: audits[id]?.score ?? null
    });

    res.status(200).json({
      ok: true,
      url: target,
      https: target.startsWith('https://'),
      performance,
      metrics: [
        metric('largest-contentful-paint', 'LCP'),
        metric('first-contentful-paint', 'FCP'),
        metric('cumulative-layout-shift', 'CLS'),
        metric('total-blocking-time', 'TBT')
      ],
      opportunities: Object.values(audits)
        .filter((audit) => audit.details && audit.details.type === 'opportunity' && audit.score !== null && audit.score < 0.9)
        .slice(0, 4)
        .map((audit) => ({ title: audit.title, displayValue: audit.displayValue || '' }))
    });
  } catch (_) {
    res.status(502).json({ ok: false, error: 'PageSpeed request failed' });
  }
};
