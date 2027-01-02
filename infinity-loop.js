'use strict';
/* ═══════════════════════════════════════════════════════════════════════
 *  v94 INFINITY-LOOP — adult autosend with size-based pacing
 *
 *  The boss's rules:
 *   · "once auto sending media ... should start when a specific group is
 *      used" — only activated, whitelisted groups get drops.
 *   · "after 10 people are in the group it starts low like 10 people 1
 *      album + 1 video per day automatic but unlimited self request as
 *      the group goes more and more only the timing changes like now it
 *      will be mostly at after a couple of hours not to flood the group"
 *   · "pics in singularity like girls things and type of girl ethnics
 *      les or straight same as bi" + "shaking twerking sucking teasing"
 *   · "make sure they don't send the same thing no matter what"
 *   · "make sure on images they send photo albums ... more professional"
 *
 *  So: 10-19 members → 1 album + 1 video every ~12h (= 1 album + 1
 *  video/day); 20-49 → every ~6h; 50-99 → every ~3h; 100+ → every ~2h.
 *  Manual member requests are NEVER throttled by this schedule.
 *  Every query is 18+ only (no minor-coded words) and every URL passes
 *  global persistent dedup in features-v94.js.
 * ═══════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');
const { writeJSONAtomic } = require('./core/atomic');
const v94 = require('./features-v94');

const STATE_FILE      = path.join(__dirname, 'data', 'infinity-loop.json');
const GAP_ENV         = process.env.INFINITY_GAP_MINUTES ? Math.max(1, parseInt(process.env.INFINITY_GAP_MINUTES, 10)) : null;
const FIRST_DROP_SEC  = Math.max(5, parseInt(process.env.INFINITY_FIRST_DROP_SEC || '180', 10));
const PICS_PER_CYCLE  = Math.max(1, Math.min(10, parseInt(process.env.INFINITY_PICS || '8', 10)));
const GIFS_PER_CYCLE  = Math.max(1, Math.min(5, parseInt(process.env.INFINITY_GIFS || '3', 10)));

const KIND_CYCLE = ['image', 'gif', 'video'];

const state = {
    enabled: (process.env.INFINITY_ENABLED || '1') !== '0',
    cycleIdx: 0,
    queryStep: 0,
    totalDrops: 0,
    lastDrop: null,        /* { kind, query, sent, ts } */
    startedAt: null
};
let deps = null;
let timer = null;
let timerGen = 0;
let busy = false;

function loadState(){
    try {
        const saved = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')) || {};
        /* enabled is env/toggle-owned — a stale file never re-enables */
        state.cycleIdx = saved.cycleIdx || 0;
        state.queryStep = saved.queryStep || 0;
        state.totalDrops = saved.totalDrops || 0;
        state.lastDrop = saved.lastDrop || null;
    } catch (e) {}
}
function saveState(){
    try { fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true }); writeJSONAtomic(STATE_FILE, state); } catch (e) {}
}
function log(level, msg){ if (deps && deps.log) deps.log(level, 'infinity', msg); }

/* v94: rotate adult ethnicity/orientation categories + action terms;
 * distinct per kind so pics, gifs and videos never share a query. */
function nextQuery(kind){
    const q = v94.infinityQuery(kind, state.queryStep);
    state.queryStep++;
    return q;
}

async function groupSizeOf(jid){
    try {
        if (deps && typeof deps.groupSize === 'function'){
            const n = await deps.groupSize(jid);
            if (Number.isFinite(n) && n > 0) return n;
        }
    } catch (e) {}
    return 10;   /* safe fallback when metadata is temporarily unavailable */
}

/* ── one kind's delivery: search → album/gif/video → item accounting ── */
async function deliverKind(kind, q, jid){
    let sent = 0, failed = 0, candidates = 0;
    if (!state.enabled) return { sent: 0, failed: 0, candidates: 0 };
    if (kind === 'image'){
        const r = await deps.searchImage(q, null);
        const urls = v94.filterFreshMedia(((r && r.images) || []).slice(0, PICS_PER_CYCLE * 3), PICS_PER_CYCLE);
        candidates = urls.length;
        if (typeof deps.sendAlbum === 'function'){
            /* ONE clean WhatsApp photo album, ordered, single caption,
             * steady 700ms gap — no jumbled one-by-one stream. */
            sent = await deps.sendAlbum(jid, urls, '📸 ' + q, { max: PICS_PER_CYCLE, taskType: 'sched', nsfw: true });
            if (sent < candidates) failed = candidates - sent;
        } else {
            for (const u of urls){
                if (!state.enabled){ log('info', 'OFF mid-album — ' + (urls.length - urls.indexOf(u)) + ' item(s) cancelled'); break; }
                try { if (await deps.sendImage(jid, u, '♾ ' + q)) sent++; else failed++; }
                catch (e) { failed++; log('warn', 'pic send threw: ' + e.message); }
            }
        }
    } else if (kind === 'gif'){
        const r = await deps.searchGif(q, null);
        const urls = v94.filterFreshMedia(((r && r.gifs) || []).slice(0, GIFS_PER_CYCLE * 3), GIFS_PER_CYCLE);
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
                try { if (await deps.sendVideo(jid, vid, '🎬 ' + q + ' — ' + (vid.title || '').slice(0, 60))) sent++; else failed++; }
                catch (e) { failed++; log('warn', 'video send threw: ' + e.message); }
            }
        }
    }
    return { sent, failed, candidates };
}

/* ── one cycle: size schedule → kind → query → album/gif/video ── */
async function dropOnce(targetJid){
    if (!deps) return;
    if (!state.enabled){ log('info', 'disabled — cycle skipped'); return; }
    if (busy){ log('info', 'previous cycle still sending — skipped this tick'); return; }
    const jid = (targetJid && String(targetJid).endsWith('@g.us')) ? targetJid : deps.targetGroup();
    if (!jid || !deps.isActiveGroup(jid)){
        log('warn', 'target group not activated — retrying in 60s (nothing leaves the focus)');
        if (!targetJid) scheduleNext(60 * 1000);
        return;
    }
    busy = true;
    const size = await groupSizeOf(jid);
    const sched = v94.scheduleForSize(size);
    const loadtest = process.env.LOADTEST === '1';
    if (!sched.active && !loadtest){
        log('info', 'group has ' + size + ' members — autosend starts at 10 (nothing sent yet); checking again in 30min');
        busy = false;
        if (!targetJid) scheduleNext(30 * 60 * 1000);
        return;
    }
    const seq = sched.kindSequence;
    let kind = seq[state.cycleIdx % seq.length];
    /* v105 VIDEOS 9pm–1am ONLY (the boss: "not supposed to send media like
     * videos unless asked for and unless 9 pm to 1 am"). An infinity step
     * that lands on 'video' OUTSIDE the night window degrades to a PIC
     * album step instead (pics/gifs keep their own cadence; asked-for
     * videos are always served by the member pipeline, this is the AUTO
     * loop only). */
    if (kind === 'video' && typeof deps.nightVideoWindow === 'function' && !deps.nightVideoWindow()){
        kind = 'image';
        log('info', 'video step outside 9pm–1am — cycling a PIC album instead (auto videos are night-window only, v105)');
    }
    const q = nextQuery(kind);
    const t0 = Date.now();
    let sent = 0, failed = 0, candidates = 0, usedKind = kind, usedQ = q;
    try {
        const gateOpen = (typeof deps.mediaGateOpen === 'function') ? deps.mediaGateOpen() : true;
        log('info', 'cycle ' + state.cycleIdx + ' starting — [' + kind + '] "' + q + '" → ' + (getGroupNameSafe(jid) || jid) +
            ' · ' + size + ' members · ' + sched.note + ' · media gate ' + (gateOpen ? 'OPEN' : 'CLOSED (memory guard)'));
        if (!gateOpen){
            state.lastDrop = { kind, query: q, sent: 0, ts: Date.now(), ms: 0, note: 'media gate closed' };
            log('warn', 'cycle ' + state.cycleIdx + ' stood down — media gate closed (memory guard); downloads resume when the gate reopens');
            return;
        }
        const r1 = await deliverKind(kind, q, jid);
        sent = r1.sent; failed = r1.failed; candidates = r1.candidates;
        /* EMPTY-POOL FALLBACK — a kind whose search yields NOTHING is
         * substituted by the next kind's drop, so every cycle delivers.
         * v105.3: the fallback must respect the 9pm–1am auto-video gate —
         * a daytime empty image cycle used to substitute a VIDEO (bypassing
         * the gate at the top of dropOnce). Walk the sequence to the next
         * NON-video kind instead. */
        if (!candidates){
            let altKind = seq[(state.cycleIdx + 1) % seq.length];
            if (altKind === 'video' && typeof deps.nightVideoWindow === 'function' && !deps.nightVideoWindow()){
                for (let s = 0; s < seq.length; s++){
                    const k2 = seq[(state.cycleIdx + 1 + s) % seq.length];
                    if (k2 !== 'video'){ altKind = k2; break; }
                }
                if (altKind === 'video') altKind = 'image';   /* all-video seq — degrade to pics */
                log('info', 'daytime empty-pool fallback rerouted to [' + altKind + '] (auto videos are 9pm–1am only, v105.3)');
            }
            const altQ = nextQuery(altKind);
            log('warn', '[' + kind + '] "' + q + '" came back empty — substituting [' + altKind + '] "' + altQ + '"');
            usedKind = altKind; usedQ = altQ;
            const r2 = await deliverKind(altKind, altQ, jid);
            sent += r2.sent; failed += r2.failed; candidates += r2.candidates;
        }
        state.totalDrops++;
        state.lastDrop = { kind: usedKind, query: usedQ, sent, failed, candidates, size, ts: Date.now(), ms: Date.now() - t0 };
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

function getGroupNameSafe(forJid){
    try {
        if (typeof deps.groupName === 'function'){ const n = deps.groupName(forJid); if (n) return n; }
        return (typeof deps.targetName === 'function') ? (deps.targetName() || null) : null;
    } catch (e) { return null; }
}

async function nextGapMs(){
    if (GAP_ENV) return GAP_ENV * 60 * 1000;
    const jid = deps && deps.targetGroup ? deps.targetGroup() : null;
    const sched = v94.scheduleForSize(await groupSizeOf(jid));
    /* <10 members: check again in 30min instead of arming a 12h timer */
    return (sched.active ? sched.gapMinutes * 60 * 1000 : 30 * 60 * 1000);
}

function scheduleNext(extraMs){
    if (timer) clearTimeout(timer);
    const gen = ++timerGen;
    (async () => {
        const ms = extraMs != null ? extraMs : await nextGapMs();
        if (gen !== timerGen) return;   /* a newer schedule won */
        if (timer) clearTimeout(timer);
        timer = setTimeout(async () => {
            try {
                const jid = deps.targetGroup();
                const size = await groupSizeOf(jid);
                const sched = v94.scheduleForSize(size);
                log('info', 'group size ' + size + ' → ' + sched.note + ' (next gap ' + (sched.active ? (sched.gapMinutes / 60) + 'h' : '30min check') + ')');
            } catch (e) {}
            dropOnce().catch(e => log('warn', 'tick: ' + e.message));
        }, ms);
        if (timer.unref) timer.unref();
    })();
}

function init(d){
    if (!d || typeof d.searchImage !== 'function') throw new Error('infinity.init: searchImage dep required');
    deps = d;
    loadState();
    state.startedAt = Date.now();
    log('info', 'INFINITY LOOP v94 ' + (state.enabled ? 'ON' : 'OFF') + ' — adult categories + photo albums + global dedup, first drop in ' + FIRST_DROP_SEC + 's, size-based schedule starts at 10 members');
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
        gapMinutes: GAP_ENV || 720,
        kinds: KIND_CYCLE,
        queriesPerKind: { image: Object.keys(v94.CATEGORIES).length + v94.ACTIONS.image.length,
                          gif: Object.keys(v94.CATEGORIES).length + v94.ACTIONS.gif.length,
                          video: Object.keys(v94.CATEGORIES).length + v94.ACTIONS.video.length },
        lastDrop: state.lastDrop,
        nextInMs: null,
        busy
    };
}

module.exports = { init, setEnabled, status, dropOnce, nextQuery, scheduleForSize: v94.scheduleForSize };
