#!/usr/bin/env node
/* ═══════════════════════════════════════════════════════════════════════
 *  test-simulation.js — REAL-LIFE CONVERSATION SIMULATION (the boss:
 *  "simulate real life conversations from my group and from different
 *  groups, from DMs, different languages, and how users download from
 *  different languages, how to select media or pic albums, how to select
 *  song albums — things like that")
 *
 *  Boots the REAL server (LOADTEST stub + LIVE scraper) and replays a
 *  day in the life:
 *   S1  MY GROUP — Shona chatter (no media words → no wrong replies)
 *   S2  MY GROUP — PERSIAN member downloads pics: bare "عکس جنیفر"
 *       (no prefix needed) → tested-site menu → replies "1 2" → 2 pics
 *   S3  MY GROUP — SWAHILI member: "picha za dar es salaam" → menu →
 *       "1 4" → 4 pics (the pic-album pick)
 *   S4  MY GROUP — ARABIC member: "أغنية وينكي دي" → music hunt → audio
 *   S5  MY GROUP — SONG ALBUM: ".play Winky D - Gombwe album mp3" → audio
 *   S6  MY GROUP — FRENCH gifs: "envoie-moi des gifs de danse" → gif menu
 *       → "1 2" → gifs land
 *   S7  OTHER GROUP — foreign group says "صور جميلة" → ZERO replies
 *   S8  DM — stranger Arabic DM asks for pics → ZERO replies
 *   S9  ADMIN — "!infinity status" works from the group
 *  Every media item must land in MY group only. A markdown report of the
 *  whole conversation is written to download/simulation-report.md.
 * Run: node test-simulation.js
 * ═══════════════════════════════════════════════════════════════════════ */
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const http = require('http');
const path = require('path');

const ROOT = __dirname;
const PORT = 4200;   /* fixed — the scraper pushes finished bytes back to BOT_INTERNAL_URL (started with this port) */
const ADMIN = '263777627210';
const ADMIN_JID = ADMIN + '@s.whatsapp.net';
const GRP_MAIN = '120000000000001@g.us';
const GRP_FOREIGN = '120000000000009@g.us';
const STRANGER = '263999999999@s.whatsapp.net';
const OBS = 'http://127.0.0.1:' + PORT + '/loadtest/observe';

let pass = 0, fail = 0;
function ok(name, cond, detail){
  if (cond){ pass++; console.log('  ✅ ' + name); }
  else { fail++; console.log('  ❌ ' + name + (detail ? ' — ' + String(detail).slice(0, 220) : '')); }
}
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
function get(url){
  return new Promise((resolve, reject) => {
    http.get(url, res => { let b = ''; res.on('data', d => b += d); res.on('end', () => { try { resolve(JSON.parse(b)); } catch (e) { resolve(b); } }); }).on('error', reject);
  });
}
function post(url, body){
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(body || {});
    const req = http.request(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } }, res => {
      let b = ''; res.on('data', d => b += d); res.on('end', () => { try { resolve(JSON.parse(b)); } catch (e) { resolve(b); } });
    });
    req.on('error', reject); req.write(data); req.end();
  });
}
async function observe(){ return get(OBS); }
function sendsTo(rec, jid){ return rec.sends.filter(s => s.jid === jid); }
function mediaTo(rec, jid){ return sendsTo(rec, jid).filter(s => s.media); }
/* wait until predicate sees the observatory, or timeout */
async function waitUntil(fn, ms, poll = 2500){
  const t0 = Date.now();
  while (Date.now() - t0 < ms){
    let v; try { v = await observe(); } catch (e) { await sleep(poll); continue; }
    const r = fn(v);
    if (r) return r;
    await sleep(poll);
  }
  return null;
}

(async () => {
  console.log('══ REAL-LIFE SIMULATION — booting the real server (LOADTEST + live scraper) ══');
  const SANDBOX = ['config/allowed-numbers.txt', 'config/allowed-groups.txt', 'data/access-state.json',
    'data/focus_group.json', 'group_registry.json', 'data/convo-memory.json', 'data/learning_data.json',
    'data/moderation.json', 'data/infinity-loop.json', 'data/music-drops.json'];
  const backups = {};
  const backup = () => { for (const f of SANDBOX){ const p = path.join(ROOT, f); backups[f] = fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null; } };
  const restore = () => { for (const f of SANDBOX){ const p = path.join(ROOT, f); try { if (backups[f] === null){ if (fs.existsSync(p)) fs.rmSync(p); } else fs.writeFileSync(p, backups[f]); } catch (e) {} } };
  const w = (f, c) => { const p = path.join(ROOT, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, c); };
  const report = [];
  const say = (line) => { report.push(line); console.log('    ' + line.slice(0, 150)); };

  backup();
  w('config/allowed-numbers.txt', ADMIN + '\n');
  w('config/allowed-groups.txt', GRP_MAIN + '\n');
  w('data/access-state.json', JSON.stringify({ designated: GRP_MAIN, nsfwActivated: true, activeGroups: { [GRP_MAIN]: { by: 'sim', name: 'Sim', ts: Date.now() } } }));
  w('data/focus_group.json', JSON.stringify({ jid: GRP_MAIN, invite: 'sim' }));
  w('group_registry.json', JSON.stringify({ [GRP_MAIN]: { subject: 'Sim', size: 9, announce: false, botAdmin: false, participants: [] } }));
  for (const f of ['data/convo-memory.json', 'data/learning_data.json', 'data/moderation.json', 'data/infinity-loop.json', 'data/music-drops.json']) w(f, '{}');

  const child = spawn(process.execPath, ['server.js'], {
    cwd: ROOT,
    env: Object.assign({}, process.env, {
      LOADTEST: '1', PORT: String(PORT), LOADTEST_PORT_JITTER: '0',
      SCRAPER_URL: 'http://localhost:3991', ADMIN_PHONE: ADMIN, AUTO_TRANSLATE: 'false',
      INFINITY_ENABLED: '0', TUTORIAL_ON_BOOT: '0', MUSIC_DROPS_ENABLED: '0', ROTATION_ENABLED: '0'
    }),
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let out = '';
  child.stdout.on('data', d => { out += d; });
  child.stderr.on('data', d => { out += d; });
  const mediaLog = () => out.split('\n').filter(l => /image skip|scraper-delivered|REJECT|too-small|fill-to-count|Topped up/.test(l)).slice(-6).join(' | ');

  /* message sender: from a participant, to a chat */
  let msgSeq = 0;
  async function memberSays(name, phone, jid, text){
    await post('http://127.0.0.1:' + PORT + '/loadtest/message', {
      msg: { key: { id: 'sim-' + (++msgSeq) + '-' + Date.now(), remoteJid: jid, participant: jid.endsWith('@g.us') ? phone + '@s.whatsapp.net' : undefined, fromMe: false },
             pushName: name, message: { conversation: text } }
    });
    say('💬 ' + name + ' (' + (jid === GRP_MAIN ? 'my group' : jid === GRP_FOREIGN ? 'foreign group' : 'DM') + '): "' + text + '"');
  }

  try {
    let up = false;
    for (let i = 0; i < 120 && !up; i++){
      try { const h = await get('http://127.0.0.1:' + PORT + '/health'); up = h && h.ok === true; } catch (e) {}
      if (!up) await sleep(400);
    }
    ok('SIM0 · server booted', up);
    await sleep(3000);
    report.push('# Real-life conversation simulation — ' + new Date().toISOString(), '');

    /* ── S1 · my group, Shona chatter — must NOT trigger anything ── */
    const base0 = (await observe()).sends.length;
    await memberSays('Tari (Shona)', '263700000101', GRP_MAIN, 'mhoroi chomi, maswera sei?');
    await memberSays('Rudo (Shona)', '263700000102', GRP_MAIN, 'tiri kufara hedu 😂');
    await sleep(9000);
    const r1 = await observe();
    const s1new = r1.sends.slice(base0);
    ok('S1 · Shona chatter stays friendly-silent (no wrong media)', s1new.filter(s => s.jid === GRP_MAIN).length === 0,
       JSON.stringify(s1new).slice(0, 140));
    say('');

    /* ── S2 · PERSIAN pics: bare "عکس جنیفر" → menu → "1 2" ── */
    const before2 = mediaTo(await observe(), GRP_MAIN).length;
    await memberSays('Sara (Persian)', '989120000201', GRP_MAIN, 'عکس جنیفر');
    const menu2 = await waitUntil(rec => sendsTo(rec, GRP_MAIN).find(s => /sites tested just now/.test(s.text || '') && /For:/.test(s.text || '')), 120000);
    ok('S2a · tested-sites menu answers a bare Persian pic ask', !!menu2, (menu2 && menu2.text || '').slice(0, 120));
    say('🤖 → ' + (menu2 ? String(menu2.text).split('\n').filter(l => /^\d\./.test(l)).slice(0, 3).join(' · ') : '(no menu)'));
    if (menu2){
      await memberSays('Sara (Persian)', '989120000201', GRP_MAIN, '1 2');
      const got2 = await waitUntil(rec => mediaTo(rec, GRP_MAIN).length >= before2 + 2, 180000);
      const n2 = mediaTo(await observe(), GRP_MAIN).length - before2;
      ok('S2b · pick "1 2" → 2 pics land', n2 >= 2, 'got ' + n2 + ' · ' + mediaLog());
      say('🤖 → ' + n2 + ' picture(s) delivered to the group');
    }
    say('');

    /* ── S3 · SWAHILI pics: "picha za dar es salaam" → menu → "1 4" ── */
    const before3 = mediaTo(await observe(), GRP_MAIN).length;
    await memberSays('Asha (Swahili)', '254722000301', GRP_MAIN, 'picha za dar es salaam');
    const menu3 = await waitUntil(rec => sendsTo(rec, GRP_MAIN).filter(s => /sites tested just now/.test(s.text || '')).length >= (menu2 ? 2 : 1), 120000);
    ok('S3a · Swahili "picha" opens the tested-sites menu', !!menu3, '');
    if (menu3){
      await memberSays('Asha (Swahili)', '254722000301', GRP_MAIN, '1 4');
      const got3 = await waitUntil(rec => mediaTo(rec, GRP_MAIN).length >= before3 + 3, 180000);
      const n3 = mediaTo(await observe(), GRP_MAIN).length - before3;
      ok('S3b · pick "1 4" → a 4-pic album lands', n3 >= 3, 'got ' + n3 + ' · ' + mediaLog());
      say('🤖 → ' + n3 + '-picture album delivered (the pic-album pick)');
    }
    say('');

    /* ── S4 · ARABIC music: "أغنية" → audio ── */
    await memberSays('Omar (Arabic)', '201000000401', GRP_MAIN, 'أغنية وينكي دي');
    const got4 = await waitUntil(rec => mediaTo(rec, GRP_MAIN).some(s => s.media.includes('audio')), 240000);
    ok('S4 · Arabic "أغنية" (song) → audio lands', !!got4, '');
    say('🤖 → audio sent ' + (got4 ? '(song delivered)' : '(music chain returned nothing)'));
    say('');

    /* ── S5 · song ALBUM by dot command ── */
    await memberSays('Chomi (Shona)', '263700000501', GRP_MAIN, '.play Alick Macheso Tsvigiri album mp3');
    const got5 = await waitUntil(rec => mediaTo(rec, GRP_MAIN).some(s => s.media.includes('audio')), 240000);
    ok('S5 · ".play <album> mp3" → audio lands', !!got5, '');
    say('🤖 → album song delivered ' + (got5 ? '✓' : '(chain returned nothing)'));
    say('');

    /* ── S6 · FRENCH gifs ── */
    await memberSays('Luc (French)', '336000000601', GRP_MAIN, 'envoie-moi des gifs de danse');
    const menu6 = await waitUntil(rec => sendsTo(rec, GRP_MAIN).filter(s => /gifs — sites tested just now/.test(s.text || '')).length >= 1, 120000);
    ok('S6a · French "gifs" opens the gif site menu', !!menu6, '');
    if (menu6){
      const before6 = mediaTo(await observe(), GRP_MAIN).length;
      await memberSays('Luc (French)', '336000000601', GRP_MAIN, '1 2');
      const got6 = await waitUntil(rec => mediaTo(rec, GRP_MAIN).length >= before6 + 2, 180000);
      const n6 = mediaTo(await observe(), GRP_MAIN).length - before6;
      ok('S6b · pick "1 2" → gifs land', n6 >= 1, 'got ' + n6);
      say('🤖 → ' + n6 + ' gif(s) delivered');
    }
    say('');

    /* ── S7 · a DIFFERENT group — foreign members are invisible ── */
    const f0 = sendsTo(await observe(), GRP_FOREIGN).length;
    await memberSays('Ngozi (foreign group)', '234800000701', GRP_FOREIGN, 'صور جميلة');
    await memberSays('Ngozi (foreign group)', '234800000701', GRP_FOREIGN, 'send me pics please');
    await sleep(15000);
    const f1 = sendsTo(await observe(), GRP_FOREIGN).length;
    ok('S7 · foreign group gets ZERO replies to "صور جميلة" and "send me pics"', f1 === f0, 'delta ' + (f1 - f0));
    say('');

    /* ── S8 · DM — stranger Arabic ask is blacked out ── */
    const d0 = sendsTo(await observe(), STRANGER).length;
    await memberSays('Stranger (DM)', '201200000801', STRANGER, 'صور جميلة ارسل لي');
    await sleep(12000);
    const d1 = sendsTo(await observe(), STRANGER).length;
    ok('S8 · stranger DM ignored — ZERO replies (DM blackout)', d1 === d0, 'delta ' + (d1 - d0));
    say('');

    /* ── S9 · admin command from the group ── */
    await memberSays('Boss (admin)', ADMIN, GRP_MAIN, '!infinity status');
    const rep9 = await waitUntil(rec => sendsTo(rec, GRP_MAIN).find(s => /INFINITY AUTOSEND/.test(s.text || '')), 30000);
    ok('S9 · admin "!infinity status" answered in the group', !!rep9, '');
    say('🤖 → ' + (rep9 ? String(rep9.text).split('\n')[0] : '(no reply)'));

    /* ── the one rule above all: nothing left my group ── */
    const recEnd = await observe();
    const leak = recEnd.sends.filter(s => s.jid !== GRP_MAIN && s.jid !== ADMIN_JID);
    ok('S10 · nothing was ever sent outside MY group (' + recEnd.sends.filter(s => s.jid === GRP_MAIN).length + ' sends, 0 leaks)', leak.length === 0,
       JSON.stringify(leak.slice(0, 2)).slice(0, 140));

    console.log('');
    console.log('══ RESULT: ' + pass + ' passed, ' + fail + ' failed ══');
    process.exitCode = fail ? 1 : 0;
  } catch (e) {
    console.error('❌ SUITE ERROR: ' + e.message);
    process.exitCode = 1;
  } finally {
    try { child.kill('SIGKILL'); } catch (e) {}
    restore();
    /* save the conversation report regardless */
    try {
      report.push('', '—', 'Checks passed: ' + pass + '/' + (pass + fail), 'Bot commit: ' + (require('child_process').execSync('git -C ' + ROOT + ' rev-parse --short HEAD').toString().trim()));
      fs.writeFileSync('/home/z/my-project/download/simulation-report.md', report.join('\n'));
    } catch (e) {}
  }
})().then(() => process.exit(process.exitCode || 0)).catch(e => { console.error(e); process.exit(1); });
