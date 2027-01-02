/* v102.0.0 — ONE-GROUP RULE + CHATTER CYCLE + JOIN SHOW + MEMBER MEDIA
 * Source-level checks (house style) for the boss's latest orders:
 *  1. only ONE group active (main) — every auto/admin activation path gated
 *  2. admin DM only — strangers blackout untouched
 *  3. chatter cycle: every 5 member messages → 20-message AI conversation
 *  4. join show: 4 long classy videos per join, adaptive throttle, privileges every 6 joins
 *  5. deploy show: 4 videos after deploy, boot FUNCTION TEST off
 *  6. member media: verbless asks ride the brain's hint; counts honoured */
const fs = require('fs');
let pass = 0, fail = 0;
function check(name, cond){
  if (cond){ pass++; console.log('  PASS ' + name); }
  else { fail++; console.log('  FAIL ' + name); }
}
const srv = fs.readFileSync(__dirname + '/server.js', 'utf8');
const foc = fs.readFileSync(__dirname + '/focus.js', 'utf8');

console.log('\n── 1. ONE-GROUP RULE — only the main group ever active ──');
check('auto-all activation DEAD (v94 rule removed)', !/ALL_GROUPS_AUTO_ACTIVATE \|\| '1'/.test(srv));
check('registry refresh activates MAIN only', /MAIN group activated \(one-group rule\)/.test(srv));
check('manual join does NOT activate', !/by:'manual-join'/.test(srv));
check('admin DM approval refuses non-main', /ONE-GROUP RULE — only the MAIN group may ever be active[\s\S]{0,120}?if \(gid !== mainGroupJid\)\{[\s\S]{0,400}?activation refused/.test(srv.replace(/\r/g,'')));
check('grouplist pick refuses non-main', /} else if \(row\.jid !== mainGroupJid\)\{[\s\S]{0,300}?ONE-GROUP RULE/.test(srv.replace(/\r/g,'')));
check('admin media command in non-main group = DM note, no activation', /chatJid !== mainGroupJid\)\{[\s\S]{0,900}one-group rule: admin media command/.test(srv.replace(/\r/g,'')));
check('!help in non-main group never activates', /admin !help in non-main group — silent, no activation/.test(srv));

console.log('\n── 2. ADMIN DM ONLY — blackout intact ──');
check('stranger DMs still blackout', /if \(DM_BLACKOUT && !chatJid\.endsWith\('@g\.us'\) && !_lidGroupShaped && !_bossDm\)/.test(srv));
check('boss DM is the only DM that passes', /const _bossDm = !chatJid\.endsWith\('@g\.us'\) && !_lidGroupShaped[\s\S]{0,120}isAdminSender/.test(srv.replace(/\r/g,'')));

console.log('\n── 3. CHATTER CYCLE — 5 messages → 20-message conversation ──');
check('cycle module exists', /v102 CHATTER CYCLE — the boss: "the ai is supposed to respond/.test(srv));
check('20-line conversation prompt', /EXACTLY 20 SHORT WhatsApp messages/.test(srv));
check('language-locked (+v104.3 Shona ban in the cycle prompt)', /use ONLY the language the group is speaking in the sample/.test(srv) && /EXCEPT SHONA/.test(srv));
check('fires on every 5th member message', /noteMainGroupMessage\(chatJid\)/.test(srv) && /mainMsgCount >= 5/.test(srv));
check('cooldown + hourly cap guards', /CYCLE_MIN_GAP_MS = 12 \* 60 \* 1000/.test(srv) && /CYCLE_HOURLY_CAP\s+= 4/.test(srv));
check('cycle never leaves the main group', /if \(chatJid !== mainGroupJid\) return false;/.test(srv));

console.log('\n── 4. JOIN SHOW — 4 long classy videos, adaptive throttle ──');
check('joinShow module exists', /const joinShow = \(function\(\)\{/.test(srv));
check('4 videos per show', /const SHOW_VIDEOS\s+= 4;/.test(srv));
check('classy HD pool pinned', /CLASSY_SITES\s+= \['EPorner HD', 'xvideos HD', 'XNXX HD', 'HD21 HD', 'RedTube HD', 'TNAFlix HD'\]/.test(srv));
check('long-first ranking used', /preferLongVideos\(ranked\)/.test(srv));
check('adaptive throttle: more joins/min → longer gap', /8 \* 60 \* 1000 \+ j \* 12 \* 60 \* 1000/.test(srv));
check('privileges card every 6 joins', /PRIV_EVERY\s+= 6;/.test(srv) && /MEMBERSHIP PRIVILEGES/.test(srv));
check('auto-join feeds the show', /joinShow\.noteJoin\('auto-join'\)/.test(srv));
check('manual join feeds the show', /joinShow\.noteJoin\('manual-join'\)/.test(srv));
check('member joins into MAIN feed the show', /joinShow\.noteJoin\('member-join/.test(srv));
check('shows land in the MAIN group only', /sendMediaUrl\(mainGroupJid, got\.r\.mediaUrl/.test(srv));

console.log('\n── 5. DEPLOY SHOW + boot junk ──');
check('deploy show fires once per boot', /joinShow\.deployShow\(\)/.test(srv) && /DEPLOY SHOW — 4 long classy videos/.test(srv));
check('boot FUNCTION TEST off (deploy test removed)', /sendAdminTutorial\('boot', true\)/.test(srv));
check('function test still available on demand', /await sendAdminTutorial\('!tutorial'\)/.test(srv));

console.log('\n── 6. MEMBER MEDIA — any member can request, counts honoured ──');
check('brain media hint kept for verbless asks', /const gIntent = detectMediaIntent\(gText\) \|\| brainMediaHint;/.test(srv));
check('hint scoped per handler (no cross-message races)', /let brainMediaHint = null;\n      if \(brain\.isEnabled\(\)\)/.test(srv.replace(/\r/g,'')));
check('hint runs the SAME fuse + token-bucket gates', /if \(gIntent && !isVague\(gIntent\.query\)\)\{[\s\S]{0,300}senderMediaFuseTripped/.test(srv.replace(/\r/g,'')));
check('video counts honoured up to 10 (focus.js)', /function capVideoCount\(n\)\{ return Math\.max\(1, Math\.min\(parseInt\(n \|\| 2, 10\) \|\| 2, 10\)\); \}/.test(foc));
check('album honours explicit count', /explicitCount > 0\) \? Math\.min\(albumSet\.length, Math\.max\(3, opts\.explicitCount\)\)/.test(srv.replace(/\r/g,'')));
check('nsfw.play count syntax intact (v99)', /v99 COUNT SYNTAX/.test(srv));

console.log('\n════════════════════════════════════════════════');
console.log('RESULT: ' + fail + ' FAILED / ' + pass + ' passed');
process.exit(fail ? 1 : 0);
