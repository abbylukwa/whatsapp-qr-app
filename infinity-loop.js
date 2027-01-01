'use strict';
/* ═══════════════════════════════════════════════════════════════════════
 *  v93.2 INFINITY-LOOP — the boss: "make an infinity query which autosends."
 *
 *  An ENDLESS autosend cycle into the boss's group only:
 *      pics album → gifs → video → pics → gifs → video → … (never stops)
 *  · Every cycle picks the NEXT query from that kind's own query roster
 *    (per-kind terms — pics/gifs/videos never share a search word), and
 *    when a roster is exhausted it WRAPS AROUND: infinite combinations,
 *    which is where the name comes from.
 *  · One drop per cycle, paced INFINITY_GAP_MINUTES apart (default 10),
 *    first drop INFINITY_FIRST_DROP_SEC after boot (default 90).
 *  · Every send rides sendImageSafe/sendGifSafe/sendMediaUrl → the
 *    one-by-one queue, the 40MB cap and the focus lock — the group gate
 *    (activated + not blacklisted) is re-checked before every cycle.
 *  · Toggle: !infinity on|off|status · env INFINITY_ENABLED=0.
 *  · State persists in data/infinity-loop.json.
 * ═══════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');
const { writeJSONAtomic } = require('./core/atomic');

const STATE_FILE      = path.join(__dirname, 'data', 'infinity-loop.json');
const GAP_MIN         = Math.max(1, parseInt(process.env.INFINITY_GAP_MINUTES || '10', 10));
const FIRST_DROP_SEC  = Math.max(5, parseInt(process.env.INFINITY_FIRST_DROP_SEC || '180', 10));
const PICS_PER_CYCLE  = Math.max(1, Math.min(12, parseInt(process.env.INFINITY_PICS || '12', 10)));
const GIFS_PER_CYCLE  = Math.max(1, Math.min(5, parseInt(process.env.INFINITY_GIFS || '3', 10)));

const KIND_CYCLE = ['image', 'gif', 'video'];

/* per-kind query rosters — the INFINITY QUERY POOL. Each kind keeps its
 * OWN terms (the boss: "make sure the test is different from vid, gif and
 * pics"); the cursor wraps around forever. Env: INFINITY_QUERIES_<KIND>.
 * v93.4.3 REAL QUERIES — the boss: "I want actual search queries you can
 * search, statistically what is being searched the most on each site per
 * media." The rosters are now the statistically most-searched adult
 * categories per media kind (what the tube galleries/gif walls index),
 * and the VIDEO roster leads with length words (full · movie ·
 * compilation · complete · 1080p) so the resolved files run BIG — the
 * boss's rule: videos are supposed to be bigger than 5MB. The URL
 * templates already carry each site's own niche (xnxx.com/search/african
 * {query}), so these words refine it instead of repeating it. */
const QUERIES = {
    image: (process.env.INFINITY_QUERIES_IMAGE || 'amateur,ebony,milf,teen,bbw,latina,lesbian,threesome,creampie,masturbation,orgy,pov')
        .split(',').map(s => s.trim()).filter(Boolean),
    gif:   (process.env.INFINITY_QUERIES_GIF   || 'amateur,ebony,milf,blowjob,handjob,creampie,threesome,lesbian,pov,orgy,bbw,bbc')
        .split(',').map(s => s.trim()).filter(Boolean),
    video: (process.env.INFINITY_QUERIES_VIDEO || 'full,movie,compilation,complete,1080p,amateur,milf,ebony,creampie,threesome,orgy,hd')
        .split(',').map(s => s.trim()).filter(Boolean)
};

const state = {
    enabled: (process.env.INFINITY_ENABLED || '1') !== '0',
    cycleIdx: 0,
    totalDrops: 0,
    lastDrop: null,        /* { kind, query, sent, ts } */
    startedAt: null
};
let deps = null;
let timer = null;
let busy = false;
const cursors = { image: 0, gif: 0, video: 0 };

function loadState(){
    try {
        const saved = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')) || {};
        /* enabled is env/toggle-owned — a stale file never re-enables */
        state.cycleIdx = saved.cycleIdx || 0;
        state.totalDrops = saved.totalDrops || 0;
        state.lastDrop = saved.lastDrop || null;
    } catch (e) {}
}
function saveState(){
    try { fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true }); writeJSONAtomic(STATE_FILE, state); } catch (e) {}
}
function log(level, msg){ if (deps && deps.log) deps.log(level, 'infinity', msg); }

function nextQuery(kind){
    const pool = QUERIES[kind] || QUERIES.image;
    const q = pool[cursors[kind] % pool.length];
    cursors[kind]++;
    return q;
}

/* ── one kind's delivery: search → send one-by-one → item accounting ──
 * v93.2.3 ACCOUNTING FIX — sendImageSafe/sendGifSafe RESOLVE false on a
 * failed download/send (they log 'image skip: …' and return; they do not
 * throw), so the old sent++ counted ATTEMPTS, not deliveries — the cycle
 * summary could say "→ 4 item(s)" when zero bytes reached WhatsApp. Now
 * every candidate's boolean result is counted and the cycle line reports
 * candidates / sent / failed — every item accounted for in the logs. */
async function deliverKind(kind, q, jid){
    let sent = 0, failed = 0, candidates = 0;
    /* v93.3.0 OFF-MEANS-OFF — !infinity off stops the in-flight album at
     * the next item boundary, not after it. The loop re-checks the switch
     * before every single send. */
    if (!state.enabled) return { sent: 0, failed: 0, candidates: 0 };
    if (kind === 'image'){
        const r = await deps.searchImage(q, null);
        const urls = ((r && r.images) || []).slice(0, PICS_PER_CYCLE);
        candidates = urls.length;
        for (const u of urls){
            if (!state.enabled){ log('info', 'OFF mid-album — ' + (urls.length - urls.indexOf(u)) + ' item(s) cancelled'); break; }
            try { if (await deps.sendImage(jid, u, '♾ ' + q)) sent++; else failed++; }
            catch (e) { failed++; log('warn', 'pic send threw: ' + e.message); }
        }
    } else if (kind === 'gif'){
        const r = await deps.searchGif(q, null);
        const urls = ((r && r.gifs) || []).slice(0, GIFS_PER_CYCLE);
        candidates = urls.length;
        for (const u of urls){
            if (!state.enabled){ log('info', 'OFF mid-album — gif item cancelled'); break; }
            try { if (await deps.sendGif(jid, u, '♾ ' + q)) sent++; else failed++; }
            catch (e) { failed++; log('warn', 'gif send threw: ' + e.message); }
        }
    } else {
        if (state.enabled){
            const vid = await deps.searchVideo(q, null);
            candidates = (vid && vid.ok && vid.mediaUrl) ? 1 : 0;
            if (candidates){
                try { if (await deps.sendVideo(jid, vid, '♾ ' + q + ' — ' + (vid.title || '').slice(0, 60))) sent++; else failed++; }
                catch (e) { failed++; log('warn', 'video send threw: ' + e.message); }
            }
        }
    }
    return { sent, failed, candidates };
}

/* ── one cycle: pick kind → pick query → search → send one-by-one ──
 * v93.3.0: dropOnce(targetJid?) — a media-on-join drop passes the group
 * that just gained members (main group OR any joined group); the regular
 * timer tick passes nothing and keeps the pinned main-group focus. */
async function dropOnce(targetJid){
    if (!deps) return;
    if (!state.enabled){ log('info', 'disabled — cycle skipped'); return; }
    if (busy){ log('info', 'previous cycle still sending — skipped this tick'); return; }
    const jid = (targetJid && String(targetJid).endsWith('@g.us')) ? targetJid : deps.targetGroup();
    if (!jid || !deps.isActiveGroup(jid)){
        /* v93.4.4: RETRY SOON, not in a full gap — on a fresh deploy the
         * group activates a few seconds AFTER this timer fires, and a
         * 10-min sleep meant the first drop was lost entirely (deploy
         * log 08:40:23 'cycle skipped'). Retry in 60s instead. */
        log('warn', 'target group not activated — retrying in 60s (nothing leaves the focus)');
        if (!targetJid) scheduleNext(60 * 1000);
        return;
    }
    busy = true;
    const kind = KIND_CYCLE[state.cycleIdx % KIND_CYCLE.length];
    const q = nextQuery(kind);
    const t0 = Date.now();
    let sent = 0, failed = 0, candidates = 0, usedKind = kind, usedQ = q;
    try {
        /* v93.2.3: the cycle accounts for EVERYTHING in the log — target,
         * media-gate state, kind, query, then candidates/sent/failed. When
         * the memory media gate is closed the cycle stands down WITHOUT
         * burning searches, and says so. */
        const gateOpen = (typeof deps.mediaGateOpen === 'function') ? deps.mediaGateOpen() : true;
        log('info', 'cycle ' + state.cycleIdx + ' starting — [' + kind + '] "' + q + '" → ' + (getGroupNameSafe(jid) || jid) + ' · media gate ' + (gateOpen ? 'OPEN' : 'CLOSED (memory guard)'));
        if (!gateOpen){
            state.lastDrop = { kind, query: q, sent: 0, ts: Date.now(), ms: 0, note: 'media gate closed' };
            log('warn', 'cycle ' + state.cycleIdx + ' stood down — media gate closed (memory guard); downloads resume when the gate reopens');
            return;
        }
        const r1 = await deliverKind(kind, q, jid);
        sent = r1.sent; failed = r1.failed; candidates = r1.candidates;
        /* v93.2.2 EMPTY-POOL FALLBACK — the sim found gif slots starving
         * (1 of N alive → every 3rd cycle dropped 0 and the stream broke).
         * A kind whose search yields NOTHING is substituted by the NEXT
         * kind's drop, so every cycle delivers something to the group. */
        if (!candidates){
            const altKind = KIND_CYCLE[(state.cycleIdx + 1) % KIND_CYCLE.length];
            const altQ = nextQuery(altKind);
            log('warn', '[' + kind + '] "' + q + '" came back empty — substituting [' + altKind + '] "' + altQ + '"');
            usedKind = altKind; usedQ = altQ;
            const r2 = await deliverKind(altKind, altQ, jid);
            sent += r2.sent; failed += r2.failed; candidates += r2.candidates;
        }
        state.totalDrops++;
        state.lastDrop = { kind: usedKind, query: usedQ, sent, failed, candidates, ts: Date.now(), ms: Date.now() - t0 };
        log(sent ? 'success' : 'warn', 'cycle ' + state.cycleIdx + ' [' + usedKind + '] "' + usedQ + '" — candidates: ' + candidates + ' · sent: ' + sent + ' · failed: ' + failed + ' · ' + Math.round((Date.now() - t0) / 1000) + 's');
    } catch (e) {
        log('warn', 'cycle failed (' + kind + ' "' + q + '"): ' + e.message);
    } finally {
        state.cycleIdx++;
        saveState();
        busy = false;
        if (!targetJid) scheduleNext();   /* join-triggered drops never re-arm the timer */
    }
}

/* group name for the cycle log — deps.groupName(jid) resolves any tracked
 * group; falls back to the pinned target's name, then the JID */
function getGroupNameSafe(forJid){
    try {
        if (typeof deps.groupName === 'function'){ const n = deps.groupName(forJid); if (n) return n; }
        return (typeof deps.targetName === 'function') ? (deps.targetName() || null) : null;
    } catch (e) { return null; }
}

function scheduleNext(extraMs){
    if (timer) clearTimeout(timer);
    const ms = extraMs != null ? extraMs : GAP_MIN * 60 * 1000;
    timer = setTimeout(() => { dropOnce().catch(e => log('warn', 'tick: ' + e.message)); }, ms);
    if (timer.unref) timer.unref();
}

function init(d){
    if (!d || typeof d.searchImage !== 'function') throw new Error('infinity.init: searchImage dep required');
    deps = d;
    loadState();
    state.startedAt = Date.now();
    log('info', 'INFINITY LOOP ' + (state.enabled ? 'ON' : 'OFF') + ' — pics→gifs→video cycle every ' + GAP_MIN + 'min, first drop in ' + FIRST_DROP_SEC + 's, queries wrap forever');
    if (state.enabled) scheduleNext(FIRST_DROP_SEC * 1000);
}

function setEnabled(v){
    state.enabled = !!v;
    saveState();
    if (state.enabled){
        log('info', 'enabled by admin — next drop soon');
        scheduleNext(8000);
    } else {
        if (timer) clearTimeout(timer);
        log('info', 'disabled by admin — the loop stops');
    }
    return state.enabled;
}

function status(){
    return {
        enabled: state.enabled,
        cycleIdx: state.cycleIdx,
        totalDrops: state.totalDrops,
        gapMinutes: GAP_MIN,
        kinds: KIND_CYCLE,
        queriesPerKind: { image: QUERIES.image.length, gif: QUERIES.gif.length, video: QUERIES.video.length },
        lastDrop: state.lastDrop,
        nextInMs: null,
        busy
    };
}

module.exports = { init, setEnabled, status, dropOnce };
