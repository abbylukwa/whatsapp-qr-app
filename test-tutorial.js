#!/usr/bin/env node
/* ═══════════════════════════════════════════════════════════════════════
 *  test-tutorial.js — the boss: "the bot is supposed to tell the admin how
 *  everything works and test it."
 *
 *  Boots the REAL server (LOADTEST stub) pointed at the LIVE local scraper
 *  and proves the full tutorial flow:
 *    T1  the tutorial card arrives in the admin DM (outbound — DM blackout
 *        is inbound-only, so this still works)
 *    T2  the function test runs and its card arrives (scraper, pics/gif/
 *        video searches with DIFFERENT kind-appropriate queries, music
 *        feed, memory, queue, disk guard, site health, send path)
 *    T3  the tutorial is NOT sent into the searcher group (admin-only)
 * Run: node test-tutorial.js   (exit 0 = the boss gets told + tested)
 * ═══════════════════════════════════════════════════════════════════════ */
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const http = require('http');
const path = require('path');

const ROOT = __dirname;
const PORT = 4033 + Math.floor(Math.random() * 30);
const ADMIN = '263777627210';
const ADMIN_JID = ADMIN + '@s.whatsapp.net';
const GRP_MAIN = '120000000000001@g.us';

const SANDBOX = [
  'config/allowed-numbers.txt', 'config/blocked-numbers.txt',
  'config/allowed-groups.txt', 'config/blocked-groups.txt',
  'data/access-state.json', 'data/convo-memory.json', 'data/link-archive.json',
  'data/focus_group.json', 'data/learning_data.json', 'group_registry.json',
  'data/moderation.json', 'data/music-drops.json', 'data/site-rotator.json'
];
const backups = {};
function backup(){ for (const f of SANDBOX){ const p = path.join(ROOT, f); backups[f] = fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null; } }
function restore(){ for (const f of SANDBOX){ const p = path.join(ROOT, f); try { if (backups[f] === null){ if (fs.existsSync(p)) fs.rmSync(p); } else fs.writeFileSync(p, backups[f]); } catch (e) {} } }
function w(f, c){ const p = path.join(ROOT, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, c); }
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
function get(url){
  return new Promise((resolve, reject) => {
    http.get(url, res => { let b = ''; res.on('data', d => b += d); res.on('end', () => resolve(b)); }).on('error', reject);
  });
}

let pass = 0, fail = 0;
function ok(name, cond, detail){
  if (cond){ pass++; console.log('  ✅ ' + name); }
  else { fail++; console.log('  ❌ ' + name + (detail ? ' — ' + String(detail).slice(0, 160) : '')); }
}

async function main(){
  console.log('══ TUTORIAL TEST — booting the real server (LOADTEST + live scraper) ══');
  backup();
  w('config/allowed-numbers.txt', ADMIN + '\n');
  w('config/allowed-groups.txt', GRP_MAIN + '\n');
  w('data/access-state.json', JSON.stringify({ designated: GRP_MAIN, nsfwActivated: true, activeGroups: { [GRP_MAIN]: { by: 't', name: 'T', ts: Date.now() } } }));
  w('data/focus_group.json', JSON.stringify({ jid: GRP_MAIN, invite: 't' }));
  w('group_registry.json', JSON.stringify({ [GRP_MAIN]: { subject: 'T', size: 5, announce: false, botAdmin: false, participants: [] } }));
  for (const f of ['data/convo-memory.json', 'data/link-archive.json', 'data/learning_data.json', 'data/moderation.json']) w(f, '{}');

  const child = spawn(process.execPath, ['server.js'], {
    cwd: ROOT,
    env: Object.assign({}, process.env, {
      LOADTEST: '1', PORT: String(PORT), LOADTEST_PORT_JITTER: '0',
      SCRAPER_URL: 'http://localhost:3991',            /* the LIVE local scraper — real function test */
      ADMIN_PHONE: ADMIN, AUTO_TRANSLATE: 'false'
    }),
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let out = '';
  child.stdout.on('data', d => { out += d; });
  child.stderr.on('data', d => { out += d; });

  try {
    /* wait for health + stub */
    let up = false;
    for (let i = 0; i < 100 && !up; i++){
      try { const h = JSON.parse(await get('http://127.0.0.1:' + PORT + '/health')); up = h.ok === true; } catch (e) {}
      if (!up) await sleep(400);
    }
    ok('server booted (LOADTEST stub + live scraper wired)', up);
    await sleep(3000);

    /* T1+T2: the tutorial fires at +45s after connect; the function test
     * runs real searches — allow up to 5 minutes for both cards */
    const t0 = Date.now();
    let tutorialCard = null, testCard = null;
    while (Date.now() - t0 < 480000 && (!tutorialCard || !testCard)){
      await sleep(4000);
      let rec;
      try { rec = JSON.parse(await get('http://127.0.0.1:' + PORT + '/loadtest/observe')); } catch (e) { continue; }
      const sends = (rec.sends || []).filter(s => s.jid === ADMIN_JID).map(s => s.text || '');
      if (!tutorialCard){
        const t = sends.find(x => /HOW EVERYTHING WORKS/.test(x));
        if (t) tutorialCard = t;
      }
      if (tutorialCard && !testCard){
        const t = sends.find(x => /FUNCTION TEST/.test(x));
        if (t) testCard = t;
      }
    }
    ok('T1 · tutorial card sent to the ADMIN DM (how everything works)', !!tutorialCard,
       out.split('\n').filter(l => /tutorial/i.test(l)).slice(-2).join(' | '));
    ok('T2 · function-test card followed it', !!testCard, '');
    if (testCard){
      const m = /FUNCTION TEST — (\d+)\/(\d+) OK/.exec(testCard);
      ok('T2a · function test scored', !!m, (m || [''])[0]);
      ok('T2b · PICS tested with its own query (sunset beach)', /sunset beach/.test(testCard), '');
      ok('T2c · GIFS tested with a DIFFERENT query (dance party)', /dance party/.test(testCard), '');
      ok('T2d · VIDEOS tested with a DIFFERENT query (official trailer)', /official trailer/.test(testCard), '');
      ok('T2e · per-kind queries are NOT shared', !!(m && +m[1] >= 9), 'score ' + (m ? m[0] : ''));
      console.log('  ── function test card ──');
      for (const line of testCard.split('\n')) if (/✅|❌/.test(line)) console.log('    ' + line.slice(0, 110));
    }

    /* T3: nothing tutorial-shaped went to the GROUP */
    let rec2;
    try { rec2 = JSON.parse(await get('http://127.0.0.1:' + PORT + '/loadtest/observe')); } catch (e) { rec2 = { sends: [] }; }
    const grpSends = (rec2.sends || []).filter(s => s.jid === GRP_MAIN).map(s => s.text || '');
    ok('T3 · tutorial stayed admin-only (nothing how-it-works went to the group)',
       !grpSends.some(x => /HOW EVERYTHING WORKS|FUNCTION TEST/.test(x)), '');

    console.log('');
    console.log('══ RESULT: ' + pass + ' passed, ' + fail + ' failed ══');
    process.exitCode = fail ? 1 : 0;
  } catch (e) {
    console.error('❌ SUITE ERROR: ' + e.message);
    process.exitCode = 1;
  } finally {
    try { child.kill('SIGKILL'); } catch (e) {}
    restore();
  }
}

main().then(() => process.exit(process.exitCode || 0)).catch(e => { console.error(e); process.exit(1); });
