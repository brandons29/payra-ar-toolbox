/**
 * Payra Visitor Capture Endpoint
 *
 * Receives page visit events from GTM on high-intent subdomains,
 * extracts the real visitor IP from request headers, and forwards
 * the payload to Clay for IP enrichment + contact lookup.
 *
 * Fires on: sage / vista / spectrum / calc / calculator / erp / book .payra.com
 *
 * Env vars required:
 *   CLAY_WEBHOOK_URL  — Clay table webhook URL (from Clay → table → Sources → Webhook)
 */

const CLAY_WEBHOOK_URL = process.env.CLAY_WEBHOOK_URL;

const HIGH_INTENT_SUBDOMAINS = new Set([
  'sage.payra.com',
  'vista.payra.com',
  'spectrum.payra.com',
  'calc.payra.com',
  'calculator.payra.com',
  'erp.payra.com',
  'book.payra.com',
]);

// Private/internal IP ranges to skip — no point enriching these
function isPrivateIp(ip) {
  if (!ip || ip === 'unknown') return true;
  return (
    ip.startsWith('127.') ||
    ip.startsWith('::1') ||
    ip.startsWith('192.168.') ||
    ip.startsWith('10.') ||
    ip.startsWith('172.16.') ||
    ip.startsWith('fc00:') ||
    ip.startsWith('fe80:')
  );
}

function extractIp(req) {
  // Vercel sets x-forwarded-for; first entry is the real client IP
  const forwarded = req.headers['x-forwarded-for'];
  if (forwarded) return forwarded.split(',')[0].trim();
  return req.socket?.remoteAddress || 'unknown';
}

// Map subdomain to the ERP / product context so Clay knows which ad campaign brought them
const SUBDOMAIN_CONTEXT = {
  'sage.payra.com':        { product: 'Sage Integration',     intent: 'erp_migration' },
  'vista.payra.com':       { product: 'Viewpoint Vista',      intent: 'erp_migration' },
  'spectrum.payra.com':    { product: 'Spectrum Integration',  intent: 'erp_migration' },
  'calc.payra.com':        { product: 'AR Calculator',         intent: 'calculator' },
  'calculator.payra.com':  { product: 'AR Calculator',         intent: 'calculator' },
  'erp.payra.com':         { product: 'ERP Hub',               intent: 'erp_research' },
  'book.payra.com':        { product: 'Demo Booking',          intent: 'demo_request' },
};

export default async function handler(req, res) {
  // CORS — GTM fires from visitor's browser cross-origin to this endpoint
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const {
    page,
    subdomain,
    utmSource,
    utmMedium,
    utmCampaign,
    utmContent,
    utmTerm,
    referrer,
    sessionCount,
    formStarted,
  } = req.body || {};

  // Only process our high-intent subdomains
  if (!HIGH_INTENT_SUBDOMAINS.has(subdomain)) {
    return res.status(200).json({ ok: true, ignored: true, reason: 'subdomain_not_tracked' });
  }

  const ip = extractIp(req);

  if (isPrivateIp(ip)) {
    return res.status(200).json({ ok: true, ignored: true, reason: 'private_ip' });
  }

  const context = SUBDOMAIN_CONTEXT[subdomain] || {};

  const payload = {
    // What Clay needs for IP enrichment
    ip,

    // Visit context — Clay passes this through to your /api/visitors webhook
    visit: {
      pages:        [page || subdomain],
      subdomains:   [subdomain],
      source:       utmSource  || (referrer?.includes('google') ? 'Google' : referrer?.includes('linkedin') ? 'LinkedIn' : 'Direct'),
      sessionCount: Number(sessionCount) || 1,
      formStarted:  Boolean(formStarted),
      lastSeen:     new Date().toISOString(),
    },

    // Campaign + product context
    utm: {
      source:   utmSource   || '',
      medium:   utmMedium   || '',
      campaign: utmCampaign || '',
      content:  utmContent  || '',
      term:     utmTerm     || '',
    },
    product:  context.product || '',
    intent:   context.intent  || '',
    capturedAt: new Date().toISOString(),
  };

  // Forward to Clay — fire and forget, never block the visitor's page load
  if (CLAY_WEBHOOK_URL) {
    fetch(CLAY_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).catch((e) => console.error('[capture] Clay webhook error:', e.message));
  } else {
    console.warn('[capture] CLAY_WEBHOOK_URL not set — payload not forwarded');
  }

  // Don't echo the full IP back to the browser
  return res.status(200).json({ ok: true, intent: context.intent || 'captured' });
}
