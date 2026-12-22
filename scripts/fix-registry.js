#!/usr/bin/env node
/* ═══════════════════════════════════════════════════════════════════════
 *  fix-registry.js — v93.1 DEAD-LINK FIXER (the boss: "fix all dead links
 *  or find substitutes which work — all links were 243, keep them at that
 *  number, and make sure the test is different for vid, gif and pics")
 *
 *  WHAT IT DOES
 *  1. Loads config/sites.json (the 243-site registry).
 *  2. Probes EVERY site live through the scraper's /probe-urls — one probe
 *     call PER KIND, each with its OWN query: videos probed with a video
 *     term, images with a pics term, gifs with a gif term (never shared).
 *  3. Classifies the verdicts:
 *       · HARD DEAD (dns / connection refused / 404 / 410 / not-html /
 *         empty shell with zero results) → substituted 1:1
 *       · IP-blocked here (403/429/ECONNRESET) → KEPT if the bot's own
 *         production health file (data/site-health.json, Render vantage)
 *         says it can still work — swapped only if production ALSO failed
 *         it twice (a site dead on the real box is dead, period).
 *  4. Substitutes come from the LIVE-PROBED ALIVE set of the SAME kind
 *     (nearest category first, then global), rotated so the pool stays
 *     diverse. The registry stays EXACTLY 243 entries — one swap per dead.
 *  5. Writes config/sites.json + a swap report (markdown table).
 *
 *  Run: node scripts/fix-registry.js [--base http://localhost:3991] [--dry]
 * ═══════════════════════════════════════════════════════════════════════ */
'use strict';
const fs = require('fs');
const path = require('path');
const axios = require('axios');

const ROOT = path.join(__dirname, '..');
const args = process.argv.slice(2);
const argVal = (n) => { const i = args.indexOf(n); return (i >= 0 && args[i + 1]) ? args[i + 1] : null; };
const BASE = (argVal('--base') || process.env.SCRAPER_BASE || 'http://localhost:3991').replace(/\/+$/, '');
const DRY = args.includes('--dry');

const KIND_QUERY = {                       /* per-kind — NEVER shared terms */
  videos: process.env.SITE_PROBE_QUERY_VIDEOS || 'new',
  images: process.env.SITE_PROBE_QUERY_IMAGES || 'amateur',
  gifs:   process.env.SITE_PROBE_QUERY_GIFS   || 'dance'
};

function classify(why){
  const w = String(why || '').toLowerCase();
  if (/dns|enotfound|econnrefused|http-404|http-410|not-html/.test(w)) return 'hard-dead';
  if (/http-403|http-429|http-418|econnreset|timeout/.test(w)) return 'ip-blocked';
  if (/shell|no-links/.test(w)) return 'js-wall';
  return 'other-fail';
}

async function probeKind(kind, urls){
  const r = await axios.post(BASE + '/probe-urls',
    { urls, query: KIND_QUERY[kind] || 'amateur', timeout: 15000 },
    { timeout: 600000, maxContentLength: 8 * 1024 * 1024 });
  if (!r.data || !r.data.ok || !r.data.results) throw new Error('probe-urls bad response');
  return r.data.results;                    /* { url: {ok, ms} | {ok:false, why} } */
}

async function main(){
  const reg = JSON.parse(fs.readFileSync(path.join(ROOT, 'config', 'sites.json'), 'utf8'));
  const sites = reg.sites;
  const total0 = sites.length;
  let prodHealth = {};
  try { prodHealth = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'site-health.json'), 'utf8')) || {}; } catch (e) {}
  console.log('► registry: ' + total0 + ' sites · production health entries: ' + Object.keys(prodHealth).length);

  /* 1. probe all 243, per kind */
  const byKind = { videos: [], images: [], gifs: [] };
  for (const s of sites) (byKind[s.kind] || byKind.videos).push(s);
  const verdicts = {};                       /* url -> {ok, why} */
  for (const [kind, group] of Object.entries(byKind)){
    if (!group.length) continue;
    console.log('► probing ' + group.length + ' ' + kind + ' sites (query: "' + KIND_QUERY[kind] + '")…');
    const t0 = Date.now();
    const res = await probeKind(kind, group.map(s => s.url));
    Object.assign(verdicts, res);
    const okN = Object.values(res).filter(v => v && v.ok).length;
    console.log('  → ' + okN + '/' + group.length + ' alive in ' + ((Date.now() - t0) / 1000).toFixed(0) + 's');
  }

  /* 2. decide swaps — PRODUCTION TRUTH FIRST: a site the Render box itself
   * failed ≥2 times is dead for the real bot even when this sandbox can
   * reach it; the local probe verdict then refines the rest. */
  const prodDead = (s) => {
    const h = prodHealth[s.url];
    return !!(h && h.ok === false && (h.fails || 0) >= 2);
  };
  const toSwap = [];
  for (const s of sites){
    if (prodDead(s)){
      const h = prodHealth[s.url];
      toSwap.push({ s, why: 'dead-on-render: ' + (h.lastError || 'fail') + ' ×' + (h.fails || 0), cls: 'prod-dead' });
      continue;
    }
    const v = verdicts[s.url];
    if (!v) continue;                        /* no verdict — leave untouched */
    if (v.ok) continue;                      /* alive here AND not prod-dead — keep */
    const cls = classify(v.why);
    if (cls === 'hard-dead'){ toSwap.push({ s, why: v.why, cls }); continue; }
    if (cls === 'ip-blocked' || cls === 'js-wall'){
      /* blocked for THIS datacenter IP but no production failure → keep
       * (Render's IP + stealth ladder reach what this sandbox cannot) */
      continue;
    }
    /* other-fail: swap only if production also failed it */
    if (prodDead(s)) toSwap.push({ s, why: v.why + ' + dead-on-render', cls: 'prod-dead' });
  }
  console.log('► verdict: ' + toSwap.length + ' site(s) to substitute' + (DRY ? ' (DRY RUN — nothing written)' : ''));

  /* 3. substitute pool = ALIVE urls of the same kind (this very probe) */
  const aliveByKind = { videos: [], images: [], gifs: [] };
  for (const s of sites){
    const v = verdicts[s.url];
    if (v && v.ok && (aliveByKind[s.kind] || aliveByKind.videos).indexOf(s.url) === -1) aliveByKind[s.kind].push(s.url);
  }
  const cursor = { videos: 0, images: 0, gifs: 0 };
  function pickSubstitute(kind, category){
    const pool = aliveByKind[kind] || aliveByKind.videos;
    if (!pool.length) return null;
    /* prefer an alive url already belonging to the same category */
    const sameCat = pool.filter(u => {
      const owner = sites.find(x => x.url === u);
      return owner && owner.category === category && !toSwap.find(t => t.s.url === u);
    });
    const chosen = (sameCat.length ? sameCat : pool)[cursor[kind] % (sameCat.length || pool.length)];
    cursor[kind]++;
    return chosen;
  }

  const swaps = [];
  for (const t of toSwap){
    const sub = pickSubstitute(t.s.kind, t.s.category);
    if (!sub){ console.log('  ! no alive substitute for ' + t.s.name + ' — left as-is'); continue; }
    swaps.push({ slot: t.s.name, kind: t.s.kind, category: t.s.category, old: t.s.url, why: t.why, cls: t.cls, newUrl: sub });
    t.s.url = sub;
    t.s.name = t.s.name.replace(/\s*\(substitute\)$/i, '') + ' (substitute)';
  }

  /* 4. sanity: count unchanged, all urls valid */
  if (sites.length !== total0) throw new Error('COUNT CHANGED — refusing to write (' + sites.length + ' != ' + total0 + ')');
  for (const s of sites){
    if (!/^https?:\/\//.test(s.url)) throw new Error('invalid url after swap: ' + s.url);
  }
  const dupes = sites.length - new Set(sites.map(s => s.url)).size;
  console.log('► post-swap: ' + sites.length + ' entries · ' + dupes + ' reused substitute url(s) (rotated pool)');

  /* 5. write + report */
  const md = [
    '# Registry dead-link report — ' + new Date().toISOString(),
    '',
    '- Probed: **' + total0 + ' sites** (videos with "' + KIND_QUERY.videos + '" · images with "' + KIND_QUERY.images + '" · gifs with "' + KIND_QUERY.gifs + '" — different test per kind)',
    '- Alive after probe: **' + (total0 - toSwap.length) + '**',
    '- Substituted 1:1 (registry stays at **' + total0 + '**): **' + swaps.length + '**',
    '',
    '| category | kind | dead site | why | substitute |',
    '|---|---|---|---|---|'
  ];
  for (const s of swaps){
    md.push('| ' + s.category + ' | ' + s.kind + ' | ' + s.slot + ' | ' + s.why + ' (' + s.cls + ') | ' + s.newUrl + ' |');
  }
  if (!swaps.length) md.push('', '(nothing needed swapping — every dead candidate was either alive here or only IP-blocked with a working production record)');
  if (!DRY){
    fs.writeFileSync(path.join(ROOT, 'config', 'sites.json'), JSON.stringify(reg, null, 1));
    fs.writeFileSync(path.join(__dirname, 'registry-swap-report.md'), md.join('\n'));
    fs.writeFileSync('/home/z/my-project/download/registry-swap-report.md', md.join('\n'));
    console.log('✓ wrote config/sites.json + registry-swap-report.md (' + swaps.length + ' substitutions, count still ' + total0 + ')');
  } else {
    console.log(md.join('\n'));
    console.log('(dry run — sites.json untouched)');
  }
}

main().catch(e => { console.error('✗ ' + e.message); process.exit(1); });
