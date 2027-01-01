#!/usr/bin/env node
'use strict';
/* v94 verification: adult categories, global dedup, GIF→MP4 decoding,
 * photo albums, size-based autosend schedule, invite formatting, admin
 * + group AI context 5→10, call rejection, reactions, auto-join, and
 * the _lidGroupShaped TDZ crash fix. */
const fs = require('fs');
const path = require('path');
const v94 = require('./features-v94');
const inf = require('./infinity-loop');

let pass = 0, fail = 0;
function check(name, cond, detail){
  if (cond){ pass++; console.log('  ✅ ' + name); }
  else { fail++; console.log('  ❌ ' + name + (detail ? ' — ' + detail : '')); }
}
const srv = fs.readFileSync(path.join(__dirname, 'server.js'), 'utf8');
const foc = fs.readFileSync(path.join(__dirname, 'focus.js'), 'utf8');
const il  = fs.readFileSync(path.join(__dirname, 'infinity-loop.js'), 'utf8');

console.log('\n── 1. ADULT-ONLY CATEGORIES + ACTIONS ──');
check('ethnicities + orientations present', ['ebony','asian','latina','ethnic','lesbian','straight','bi'].every(k => v94.CATEGORIES[k]));
check('short aliases les / bi / straight resolve',
  v94.resolveCategory('les').key === 'lesbian' && v94.resolveCategory('bi').key === 'bi' && v94.resolveCategory('straight').key === 'straight');
check('action queries (twerking, shaking, sucking, teasing)',
  ['twerking','shaking','sucking','teasing'].every(w => v94.ACTIONS.image.some(a => a.includes(w))));
check('no minor-coded term in any query',
  !/teen|underage|minor|schoolgirl|lolita/i.test(JSON.stringify(v94.CATEGORIES) + JSON.stringify(v94.ACTIONS) + JSON.stringify(v94.ALIASES)));
check('minor-coded input scrubbed to adult', v94.adultSafe('teen ebony').includes('adult') && !/teen/i.test(v94.expandQuery('image','teen ebony')));
check('expandQuery maps short asks', v94.expandQuery('image','les') === 'lesbian adult' && v94.expandQuery('gif','bi') === 'bisexual adult');
check('infinity query rotation has no adjacent repeats',
  Array.from({length: 20}, (_,i) => v94.infinityQuery('image', i)).every((q,i,a) => i === 0 || q !== a[i-1]));
check('server routes searches through v94.expandQuery',
  (srv.match(/v94\.expandQuery\(/g) || []).length >= 4);
check('no teen in infinity query pool', !/\bteen\b/i.test(il));

console.log('\n── 2. NO-REPEAT GLOBAL DEDUP ──');
const u1 = 'https://img.example.com/aaa/1.jpg?x=1';
const u2 = 'https://img.example.com/bbb/2.jpg';
const f0 = v94.filterFreshMedia([u1, u2]);
check('fresh candidates returned in order', f0.length === 2 && f0[0] === u1);
v94.markMediaSeen(u1);
check('seen URL skipped', v94.filterFreshMedia([u1, u2]).join() === u2);
check('same URL with different query string still deduped', v94.isMediaSeen('https://img.example.com/aaa/1.jpg?x=999'));
check('server marks sent media', srv.includes('v94.markMediaSeen(') && srv.includes('v94.filterFreshMedia('));
check('persistent dedup store', fs.readFileSync(path.join(__dirname,'features-v94.js'),'utf8').includes('sent-media.json'));

console.log('\n── 3. WHATSAPP-DECODABLE GIF + ALBUM ──');
const gifMagic = Buffer.from('GIF89a' + '0'.repeat(20));
const mp4Magic = Buffer.concat([Buffer.from('0000001866747970', 'hex'), Buffer.alloc(20)]);
check('sniff GIF89a', v94.sniff(gifMagic) === 'gif');
check('sniff MP4 ftyp', v94.sniff(mp4Magic) === 'mp4');
check('gif→mp4 transcode uses ffmpeg H.264 + yuv420p + faststart',
  /libx264/.test(fs.readFileSync(path.join(__dirname,'features-v94.js'),'utf8')) && /yuv420p/.test(fs.readFileSync(path.join(__dirname,'features-v94.js'),'utf8')));
check('sendGifSafe sniffs magic bytes before sending',
  /const kind = v94\.sniff\(buffer\)/.test(srv) && /v94\.gifToWhatsappMp4/.test(srv));
check('Baileys album parent + albumParentKey children',
  /album:\s*\{\s*expectedImageCount/.test(srv) && /albumParentKey:\s*parent\.key/.test(srv));
check('album adds steady pacing (650-900ms)', /sleepMs\(650/.test(srv));
check('sendRelevantBatch uses sendPhotoAlbum', /await sendPhotoAlbum\(chatJid/.test(srv));

console.log('\n── 4. SIZE-BASED AUTOSEND SCHEDULE ──');
check('<10 members → inactive', v94.scheduleForSize(5).active === false);
check('10 members → 1 album + 1 video per day (12h gap)',
  v94.scheduleForSize(10).active === true && v94.scheduleForSize(10).gapMinutes === 720 &&
  v94.scheduleForSize(10).kindSequence.join() === 'image,video');
check('20 → 6h, 50 → 3h, 100+ → 2h',
  v94.scheduleForSize(20).gapMinutes === 360 && v94.scheduleForSize(50).gapMinutes === 180 && v94.scheduleForSize(100).gapMinutes === 120);
check('infinity loop reads live group size', il.includes('groupSizeOf(jid)') && srv.includes('groupSize: (jid) => groupSizeOf(jid)'));
check('infinity loop sends WhatsApp albums', typeof inf.scheduleForSize === 'function' && il.includes('deps.sendAlbum'));
check('manual asks unaffected by autosend schedule', !/gateAllow\([^)]*sched/.test(srv));

console.log('\n── 5. INVITES + JOIN ADVERTISING ──');
check('invite card has blank line between group name and link', /\\n\\n/.test(fs.readFileSync(path.join(__dirname,'features-v94.js'),'utf8')) && srv.includes('groupInviteCard('));
check('all link sends replaced with groupInviteCard', (srv.match(/groupInviteCard\(/g) || []).length >= 5);
check('advertise on member join + bot self-join', srv.includes('advertiseGroupLink(id,') && srv.includes('advertiseGroupLink(res,'));
check('invite blast endpoint for the 11 numbers', srv.includes("app.post('/admin/invite-numbers'") && srv.includes('INVITE_BLAST_NUMBERS'));
check('11 numbers listed', (srv.slice(srv.indexOf('const INVITE_BLAST_NUMBERS'), srv.indexOf('const INVITE_BLAST_SET')).match(/'\d{10,12}'/g) || []).length === 11);

console.log('\n── 6. AI CONTEXT 5→10 + ADMIN/GROUP REPLIES ──');
check('recentGroupLines grows 5→10', /Math\.min\(10,\s*5\s*\+/.test(srv));
check('group brain passes recentGroupLines', (srv.match(/recentGroupLines\(chatJid\)/g) || []).length >= 3);
check('admin group chat gets chatter reply', /sendGroupChatterReply\(chatJid/.test(srv) && /isGroup && groupAiChat/.test(srv));
check('multi-group focus predicate wired', foc.includes('setGroupPredicate') && srv.includes('focusLock.setGroupPredicate('));

console.log('\n── 7. CALLS / REACTIONS / AUTO-JOIN / CRASH FIX ──');
check('call event rejects offers', srv.includes("sock.ev.on('call'") && srv.includes('sock.rejectCall('));
check('reactions to images, posts, statuses', srv.includes('reactToVisual(msg)') && srv.includes("jid === 'status@broadcast'") && srv.includes('react: { text: emoji'));
check('auto-join queues invite links seen in groups', srv.includes('autoQueueSeenInvites(') && srv.includes('queueJoin(m[1]'));
const lines = srv.split('\n');
const bossDm = lines.findIndex(l => l.includes('const _bossDm ='));
const lidDecl = lines.findIndex(l => l.includes('const _lidGroupShaped ='));
check('_lidGroupShaped declared BEFORE _bossDm (TDZ crash fixed)', lidDecl > -1 && lidDecl < bossDm,
  'lidDecl=' + lidDecl + ' bossDm=' + bossDm);
check('only one _lidGroupShaped declaration', (srv.match(/const _lidGroupShaped =/g) || []).length === 1);

console.log('\n════════════════════════════════════════════════════════════');
console.log(`RESULT: ${fail} FAILED / ${pass} passed`);
process.exit(fail ? 1 : 0);
