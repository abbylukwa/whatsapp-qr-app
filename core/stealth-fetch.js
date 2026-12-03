/* ═══════════════════════════════════════════════════════════════════
 *  v92.9.41 STEALTH FETCH — thin client to intelligent-scraper
 *
 *  The stealth Chrome stack (@sparticuz/chromium + puppeteer-core/
 *  stealth) MOVED to the intelligent-scraper service (v4.9.0) — it was
 *  the last ~350MB of browser weight on this box and the root cause of
 *  the free-tier disk breach. This module keeps the EXACT export shape
 *  the old in-process version had, so every caller is untouched, but
 *  the render now happens over HTTP:
 *
 *      POST {SCRAPER_URL}/stealth-fetch  {"url":"…"}
 *      → { ok: true, bytes, html }  |  502 { ok:false, error }
 *
 *  Callers (server.js /stealth-fetch proxy) keep falling back to their
 *  own ladders on failure, same as before. No browser is ever launched
 *  on THIS process — nothing extracts to /tmp here anymore.
 * ═══════════════════════════════════════════════════════════════════ */
'use strict';

const axios = require('axios');

const SCRAPER_BASE = (process.env.SCRAPER_URL || process.env.SCRAPER ||
  'https://intelligent-scraper.onrender.com').replace(/\/+$/, '');

/* kept for compatibility — callers (scraper ladder) still import it to
 * pre-screen challenge shells before/after renders. Pure function. */
function looksChallenged(html){
  return !!html && /One moment, please|window\.location\.reload\(\)|challenge-platform|cf-browser-verification/i.test(html.slice(0, 20000));
}

/* Render a URL on the scraper's stealth Chrome. Returns final HTML
 * (throws on hard failure — callers fall back to their own ladders). */
async function stealthFetchHtml(url, opts = {}){
  const timeoutMs = opts.timeoutMs || 60000;
  const r = await axios.post(SCRAPER_BASE + '/stealth-fetch',
    { url: String(url) },
    {
      timeout: Math.max(timeoutMs + 60000, 120000),   /* the scraper's challenge loop can legally take minutes */
      validateStatus: () => true,
      maxContentLength: 32 * 1024 * 1024,
      ...(process.env.STEALTH_TOKEN ? { headers: { 'x-bb-token': process.env.STEALTH_TOKEN } } : {})
    });
  const body = r.data || {};
  if (!body.ok || typeof body.html !== 'string'){
    const err = new Error('scraper stealth failed: ' + (body.error || ('http ' + r.status)));
    if (r.status >= 500 && body.retryable) err.retryable = true;
    throw err;
  }
  return body.html;
}

/* compat: there is no local browser anymore — fail loud and clear so a
 * stray caller (platform posting, headful login) reports the truth
 * instead of hunting for Chrome that will never exist on this box. */
async function getBrowser(){
  throw new Error('local stealth browser retired (v92.9.41) — Chrome lives on intelligent-scraper (SCRAPER_URL=' + SCRAPER_BASE + '/stealth-fetch)');
}

/* compat: nothing to close — kept so shutdown paths never crash. */
async function shutdownBrowser(){ /* no local browser since v92.9.41 */ }

module.exports = { stealthFetchHtml, getBrowser, shutdownBrowser, looksChallenged };
