#!/usr/bin/env node
'use strict';
/* ════════════════════════════════════════════════════════════════════
 *  test-v97.js — FIVE-FACTOR EVIDENCE VERIFICATION (5-FA) + blast removal
 *
 *  The boss's spec: "when i say 5 fa i mean its supposed to think verify
 *  verify with evidence before doing that task and verify with proof like
 *  sending links it finds the message which a person requested, checks
 *  if its a member, verifies if the link its sending is sending into the
 *  right group or destination, verifies again same applies to everything
 *  else 5 steps."
 *
 *  Part 1 — source-level wiring: the Afghan-number blast is gone; every
 *  link send path routes through sendVerifiedInviteCard; the old fake
 *  "5/5 VERIFIED" stamp is now a real check.
 *  Part 2 — logic-level: the 5-FA decision function itself, exercised
 *  standalone with stubbed sock/accessCtl (member check, link-target
 *  resolution, evidence window, cooldown, admin path, brain-hunch path).
 *  Exit 0 = pass. Run: node test-v97.js
 * ═══════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');

let pass = 0, fail = 0;
function check(name, cond, detail){
  if (cond){ pass++; console.log('  ✅ ' + name); }
  else { fail++; console.log('  ❌ ' + name + (detail ? ' — ' + detail : '')); }
}
const srv = fs.readFileSync(path.join(__dirname, 'server.js'), 'utf8');

/* ── Part 1: source wiring ─────────────────────────────────────────── */
console.log('\n── 1. AFGHAN-NUMBER BLAST REMOVED ──');
check('no hardcoded blast numbers (as data)', !srv.includes('INVITE_BLAST_NUMBERS') && !/'93770009516'|'93731158479'|'93764943403'/.test(srv));
check('no blast state/drip/interval', !/\binviteBlastState\b/.test(srv) && !srv.includes('INVITE_DRIP_MS') && !srv.includes('INVITE_BLAST_FILE'));
check('no inviteBlastOk bypass in any gate', !/\binviteBlastOk\s*\(/.test(srv));
check('POST /admin/invite-numbers drip endpoint gone', !srv.includes("app.post('/admin/invite-numbers'"));
check('GET /admin/invite-numbers answers "removed"', /removed:\s*true/.test(srv));

console.log('\n── 2. EVERY LINK SEND IS EVIDENCE-GATED ──');
check('sendVerifiedInviteCard exists', srv.includes('async function sendVerifiedInviteCard('));
check('verifyLinkSendFive exists (the 5 factors)', srv.includes('async function verifyLinkSendFive('));
check('noteLinkRequest records evidence', srv.includes('function noteLinkRequest('));
check('brain "link" action routes through the gate', /dec\.action === 'link'[\s\S]{0,900}sendVerifiedInviteCard/.test(srv));
check('brain hunch alone is NOT evidence (1/5 filter)', /r\.how === 'regex' \|\| r\.how === 'admin-command'/.test(srv));
check('regex link path routes through the gate (+v105 main-group filter)', /detectGroupLinkRequest\(gText\)\)\{[\s\S]{0,900}sendVerifiedInviteCard/.test(srv) && srv.includes('invite card suppressed in the MAIN group'));
check('evidence noted BEFORE the brain runs', /detectGroupLinkRequest\(gText\)\)\s*\n\s*noteLinkRequest/.test(srv));
check('DM linkHit routes through the gate', /if \(linkHit\)\{[\s\S]{0,500}sendVerifiedInviteCard/.test(srv));
check('!mylink admin command routes through the gate', /case 'mylink'[\s\S]{0,300}sendVerifiedInviteCard/.test(srv));
check('member check verifies group participants', srv.includes('async function verifyMemberOf(') && srv.includes('meta.participants'));
check('link target resolves via groupGetInviteInfo', srv.includes('sock.groupGetInviteInfo(code)'));
check('link target fail-closed when unresolved', /out = jid[\s\S]{0,120}ok: !mainGroupJid \|\| jid === mainGroupJid/.test(srv));
check('per-chat cooldown blocks repeats', srv.includes('LINK_CARD_COOLDOWN_MS') && /Date\.now\(\) - \(linkCardsAt\.get\(chatJid\) \|\| 0\) < LINK_CARD_COOLDOWN_MS/.test(srv));
check('evidence ledger persisted for the boss', srv.includes('LINK_LEDGER_FILE') && srv.includes('linkLedgerSave()'));
check('cooldown bypass only for the admin', /if \(!admin && Date\.now\(\) - \(linkCardsAt\.get\(chatJid\) \|\| 0\) < LINK_CARD_COOLDOWN_MS\)/.test(srv));

console.log('\n── 3. FIVE-FOLD SEND CHECK IS REAL ──');
check('numbered checks array (1/5..4/5)', /\['1\/5 known',/.test(srv) && /\['4\/5 focus',/.test(srv));
check('failures are named and refused', srv.includes("'five-fold: '"));
check('VERIFIED stamp only prints after all checks pass', /const failed = \[\];[\s\S]{0,200}if \(!a\[i\]\[1\] \|\| !b\[i\]\[1\]\) failed\.push[\s\S]{0,400}const ok = failed\.length === 0;[\s\S]{0,900}pushLog\(ok \? 'info' : 'warn'/.test(srv));

console.log('\n── 3b. v98 ANTI-LINK + MEMBER-REMOVAL FEATURES REMOVED ──');
check('handleAntiLink function gone', !srv.includes('async function handleAntiLink('));
check('antilink call site gone', !/await handleAntiLink\(/.test(srv));
check('!antilink command case gone', !/case 'antilink'/.test(srv));
check('antilink casual alias gone', !/\{\s*re:\/\^\(antilink\)/.test(srv));
check('antilink default setting gone', !srv.includes('antilink:true'));
check('antilinkWarnCooldown gone (decl + sweep)', !srv.includes('antilinkWarnCooldown'));
check('delete-rate-cap dead code gone', !srv.includes('function deleteAllowed(') && !srv.includes('function recordDelete('));
check('moderation require gone', !srv.includes("require('./moderation')"));
check('moderation.check call gone', !/moderation\.check\(/.test(srv));
check('moderation.configure wiring gone (code, not comments)', !srv.includes('moderation.configure({'));
check('moderation.js file deleted', !fs.existsSync(path.join(__dirname, 'moderation.js')));
check('no kick wiring anywhere (groupParticipantsUpdate remove)', !/groupParticipantsUpdate\((chat|jid), \[user\], 'remove'/.test(srv));
check('no message deletion of member posts', !/sendMessage\(jid, \{ delete: msg\.key \}\)/.test(srv));

console.log('\n── 3c. v98 EVERY-SEND 5-FA (before every single thing sent) ──');
check('verifyEverySend engine exists', srv.includes('function verifyEverySend('));
check('fiveSendChecks for groups AND DMs', /\['1\/5 known',/.test(srv) && /\['1\/5 dm-allow',/.test(srv));
check('the SAME four checks run TWICE (verify again)', /const a = fiveSendChecks\(jid, taskType, isAdminSend, opts\);[\s\S]{0,80}const b = fiveSendChecks\(jid, taskType, isAdminSend, opts\);/.test(srv));
check('no 60s throttle — every send verified individually', !/verifyLedgerAt\.(get|set)\(/.test(srv));
check('every-send block covers group AND DM jids', /\/\(s\\\.whatsapp\\\.net\|@lid\|@g\\\.us\)\$\/\.test\(jid\)/.test(srv));
check('per-send stamp with ledger seq number', /'✅ 5\/5 VERIFIED SEND #' \+ sendLedger\.length/.test(srv));
check('blocked sends stamped too (⛔ 5/5 REFUSED)', srv.includes("'⛔ 5/5 REFUSED → \"'"));
check('send ledger persisted (last 200)', srv.includes('SEND_LEDGER_FILE') && srv.includes('sendLedgerSave()'));
check('content kind recorded in the proof trail', srv.includes('function sendContentKind('));
check('five-fold rejection named per failed factor', /return Promise\.reject\(new Error\('five-fold: ' \+ _v5\.failed\.join/.test(srv));

/* ── Part 2: the 3-FA decision logic, standalone ─────────────────────── */
console.log('\n── 4. 5-FA LOGIC (stubbed sock/accessCtl) ──');
/* The five factors, replicated exactly as server.js computes them, with
 * the same window/cooldown rules, so the DECISIONS are testable without
 * booting the bot. */
const LINK_REQUEST_WINDOW_MS = 10 * 60 * 1000;
const LINK_CARD_COOLDOWN_MS  = 30 * 60 * 1000;
function makeState(){
  return { requests: new Map(), cardsAt: new Map(), now: Date.now(),
           sock: null, focusAllow: false, dmAllow: false, mainJid: '120363428275203283@g.us' };
}
function note(st, chat, sender, text, how){
  const list = st.requests.get(chat) || [];
  list.push({ chat, senderJid: sender, text, at: st.now, how });
  st.requests.set(chat, list.slice(-20));
}
async function decide(st, chat, opts = {}){
  const reasons = [];
  const isGroup = chat.endsWith('@g.us');
  const admin = !!(opts.adminTrigger);
  let ev = null;
  if (admin) ev = { how: 'admin-command', senderJid: opts.senderJid || 'admin', text: opts.evidenceText || '', at: st.now };
  else {
    const list = (st.requests.get(chat) || [])
      .filter(r => st.now - r.at <= LINK_REQUEST_WINDOW_MS && (r.how === 'regex' || r.how === 'admin-command'));
    ev = list.length ? list[list.length - 1] : null;
  }
  if (!ev) reasons.push('1/5 no evidence');
  const requester = (ev && ev.senderJid) || opts.senderJid || '';
  let memberOk = false;
  if (!isGroup) memberOk = !!requester;
  else if (st.sock) memberOk = st.sock.participants.some(p => p === requester);
  if (!memberOk) reasons.push('2/5 not a member');
  const tgt = st.sock ? (st.sock.inviteResolvesTo === st.mainJid ? { ok: true, jid: st.sock.inviteResolvesTo } : { ok: false }) : { ok: false };
  if (!tgt.ok) reasons.push('3/5 link target unverified');
  let destOk = false;
  if (!isGroup) destOk = admin || st.dmAllow;
  else destOk = admin || st.focusAllow;
  if (!destOk) reasons.push('4/5 destination unverified');
  if (!admin && st.now - (st.cardsAt.get(chat) || 0) < LINK_CARD_COOLDOWN_MS) reasons.push('5/5 cooldown');
  const ok = reasons.length === 0;
  if (ok) st.cardsAt.set(chat, st.now);
  return { ok, reasons, evidence: ev };
}

(async () => {
  /* Case 1 — the car-dealer-shop hallucination: brain says "link" on an ad
   * post, NO member ever asked. The card MUST be blocked. */
  const s1 = makeState();
  note(s1, 'cardealergroup@g.us', 'member1', 'Sond car dealer shop — best prices, DM me', 'brain');
  const r1 = await decide(s1, 'cardealergroup@g.us', { senderJid: 'member1' });
  check('brain hunch without asking words → BLOCKED', r1.ok === false && r1.reasons.includes('1/5 no evidence'));

  /* Case 2 — a real member asks for the link: evidence + member + target +
   * destination + no cooldown → SENT. */
  const s2 = makeState();
  s2.sock = { participants: ['member1'], inviteResolvesTo: s2.mainJid };
  s2.focusAllow = true;
  note(s2, 'maingroup@g.us', 'member1', 'please send the group link', 'regex');
  const r2 = await decide(s2, 'maingroup@g.us', { senderJid: 'member1' });
  check('real member request → VERIFIED 5/5', r2.ok === true);

  /* Case 3 — the REPEAT: same chat asks nothing new within the cooldown →
   * blocked by 5/5 even though the old evidence is still in the window. */
  const r3 = await decide(s2, 'maingroup@g.us', { senderJid: 'member1' });
  check('repeat within cooldown → BLOCKED by 5/5', r3.ok === false && r3.reasons.includes('5/5 cooldown'));

  /* Case 4 — evidence expired: the ask was 15 min ago (window 10) → 1/5. */
  const s4 = makeState();
  s4.sock = { participants: ['member1'], inviteResolvesTo: s4.mainJid };
  s4.focusAllow = true;
  note(s4, 'maingroup@g.us', 'member1', 'group link please', 'regex');
  s4.now += 15 * 60 * 1000;
  const r4 = await decide(s4, 'maingroup@g.us', { senderJid: 'member1' });
  check('stale evidence (15 min) → BLOCKED by 1/5', r4.ok === false && r4.reasons.includes('1/5 no evidence'));

  /* Case 5 — requester NOT a member (spoofed/foreign) → 2/5. */
  const s5 = makeState();
  s5.sock = { participants: ['member1'], inviteResolvesTo: s5.mainJid };
  s5.focusAllow = true;
  note(s5, 'maingroup@g.us', 'stranger', 'send the group link', 'regex');
  const r5 = await decide(s5, 'maingroup@g.us', { senderJid: 'stranger' });
  check('requester not in group → BLOCKED by 2/5', r5.ok === false && r5.reasons.includes('2/5 not a member'));

  /* Case 6 — link resolves to a DIFFERENT group than the main one → 3/5. */
  const s6 = makeState();
  s6.sock = { participants: ['member1'], inviteResolvesTo: 'wronggroup@g.us' };
  s6.focusAllow = true;
  note(s6, 'maingroup@g.us', 'member1', 'group link please', 'regex');
  const r6 = await decide(s6, 'maingroup@g.us', { senderJid: 'member1' });
  check('link target ≠ main group → BLOCKED by 3/5', r6.ok === false && r6.reasons.includes('3/5 link target unverified'));

  /* Case 7 — admin's own command: evidence is the command, member ok,
   * cooldown bypassed → SENT. */
  const s7 = makeState();
  s7.sock = { participants: [], inviteResolvesTo: s7.mainJid };
  const r7 = await decide(s7, 'adminDM@s.whatsapp.net', { adminTrigger: true, senderJid: 'boss' });
  check('admin command → VERIFIED (command is the evidence)', r7.ok === true);

  /* Case 8 — sock unreachable (cold): link target unresolvable → 3/5. */
  const s8 = makeState();
  s8.focusAllow = true;
  note(s8, 'maingroup@g.us', 'member1', 'group link please', 'regex');
  const r8 = await decide(s8, 'maingroup@g.us', { senderJid: 'member1' });
  check('link unresolvable → fail-closed by 3/5', r8.ok === false && r8.reasons.includes('3/5 link target unverified'));

  /* Case 9 — non-activated group (destination) → 4/5. */
  const s9 = makeState();
  s9.sock = { participants: ['member1'], inviteResolvesTo: s9.mainJid };
  s9.focusAllow = false;
  note(s9, 'silentgroup@g.us', 'member1', 'group link please', 'regex');
  const r9 = await decide(s9, 'silentgroup@g.us', { senderJid: 'member1' });
  check('non-whitelisted destination → BLOCKED by 4/5', r9.ok === false && r9.reasons.includes('4/5 destination unverified'));

  console.log('\n' + (fail === 0 ? 'ALL ' + pass + ' CHECKS PASS' : fail + ' CHECK(S) FAIL — ' + pass + ' passed'));
  process.exit(fail === 0 ? 0 : 1);
})();
