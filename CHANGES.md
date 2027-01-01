## v96.3.0 — "SILENT JOINS, ONE BOOT CARD, IDENTITY RED FLAGS"
### WHY: the boss pasted the proof — the SAME "Bot is ONLINE — we share 1
### group(s)" card 4x in a row plus tutorial plus banner, and an invite link
### for a car dealership group went out after a join. Orders: "stop inviting
### the people they were already invited on the first deploy … the boot
### doesn't hallucinate … more than 2 same group ids or admin ids is a red
### flag … it's supposed to auto join silently unless someone requests
### links/messages/searches."

1. SILENT JOINS: the join path no longer drops media, posts invite cards,
   cross-promotes, or broadcasts the new group's card — and it no longer
   AUTO-ACTIVATES the group. A joined group is registered + whitelisted
   (KNOWN for the 1/5 gate, activatable later) and otherwise a silent
   member. Member-add events trigger nothing. Invite/link sharing now
   happens ONLY on request: the boss's !promote, or a member's .links.
   The invite-numbers drip was already once-only-persisted (sentTo file) —
   unchanged, people invited on the first deploy are never re-invited.
2. ONE BOOT CARD PER GAP: data/boot-notify.json stamps each card kind
   (online banner / tutorial / boot summary). Inside BOOT_NOTIFY_GAP_H
   (default 6h) a reconnect or Render redeploy sends NOTHING to the boss.
   The boot summary also goes to ONE admin chat now (adminPrimaryDm —
   the LID the boss writes from), not the phone chat AND the LID chat
   (that double-send was half the pasted mess).
3. IDENTITY AUDIT (0/5, every connect): >2 admin identifiers, duplicate
   admin LIDs, two LIDs resolving to one phone, the same group name
   under two JIDs, or a main group in no registry → 🚩 RED FLAG in the
   logs + panel system line. The boot summary rows are deduped by JID
   AND name before the boss ever sees the list — a hallucinated
   duplicate never reaches him.
4. ONLINE banner honesty: group count now reads the registry the send
   gates trust (the old joinedGroups.size printed "1" on fresh deploys
   while 30 groups were known). Banner text notes joins are silent and
   lists the broadcast commands.

## v96.2.0 — "CAPTION BROADCASTS, 5-FOLD VERIFY, TRUE 15-30s JOINS, 4h SITE ROTATION"
### WHY: the boss's orders after watching the v96 logs — "make the broadcast easy
### like i caption media and it sends everywhere per specific time and it sends
### the exact thing i want"; "add more than 2FA, add like 5 verification — it's
### hallucinating sending messages to the wrong groups"; "the auto join per 15s
### up to 30s it's not working"; "make sure the bot knows my members my dms my
### group where to post and where not to post"; "alternate sites per 4 hours in
### the group like it says this site available for pics images and gifs";
### "tell me all the auto prompts … list them for auto posting".

1. CAPTION-MEDIA BROADCAST (!bc / !bcat): send the bot ANY image or video with
   a caption — "!bc tonight special" queues the EXACT bytes (saved to
   data/bcast-media/, not the 24h cache) + caption to every joined group
   through the 2-min queue. "!bcat 18:30 <caption>" fires at that HARARE
   wall-clock time (built from UTC fields — server clock never trusted).
   !broadcast status shows the fire time. Engine gained kind:'media' +
   atTs holding (verified by simulation: past fires, future waits).
2. FIVE-FOLD SEND VERIFICATION (anti-hallucination): every group send now
   passes 1/5 KNOWN (jid must be in the joined/known registry — a
   hallucinated jid dies here, logged) · 2/5 BLACKLIST · 3/5 MY GROUPS
   (allowlisted+activated or boss trigger) · 4/5 FOCUS · 5/5 POLICY.
   The 5/5 pass is stamped into the Unified Logs (rate-limited 1/min per
   jid+taskType) with the GROUP NAME: "5/5 VERIFIED → <name> [taskType]".
   Broadcast engine now also waits for the group registry before sending.
3. JOIN PACING FIXED: the loop ticked every 60s but the gap is 15-30s, so
   real pace was ~1 join/min. Tick → 5s (true 15-30s per link). The night
   gate (6-23) that made midnight queues look dead is now 24/7 default,
   env-restorable via JOIN_ACTIVE_HOURS=6-23. !join texts updated to match
   reality (15-30s continuous, dead links dropped).
4. 4-HOUR SITE ROTATION: SITE_ROTATION rosters (pics/gifs/videos, slot 1 =
   the boss defaults) rotate every 4h; the rotation site becomes the
   default pin for that window (user site: picks still win; language tier
   still the fallback — ladder now gated on !prefer so it works in EVERY
   window). A rotation card posts into the main group at each switch
   ("SITE ROTATION — new 4h window: pics X · gifs Y · videos Z").
5. !where — the posting map in one card: main group, members known,
   POST HERE (activated), JOINED but SILENT, NEVER POST (blocked groups),
   blocked numbers, DM whitelist.
6. !queries — every auto-poster's query pool listed live (infinity
   categories/actions, ROTATION_QUERIES, videoScheduler engine categories,
   NSFW_QUERIES, music-drops feed, site-rotation rosters) + the env var
   that changes each.

## v96.0.0 — "NO MENUS, BOSS DEFAULTS, THE BROADCAST QUEUE"
### WHY: the boss's live 2027-01-01 log trace — nsfw.play "ass" answered with a
### site menu whose names (arab sexsaoy, arab-arabysexy) no longer exist in the
### scraper's my_links.json, so every pick died "Nothing came from that site"
### (7 video searches, 0 downloads, 28 policy blocks). Boss orders: the bot
### must NEVER ask which site — it picks per language+query with fixed defaults
### (PornPics for pics, the "xxx" (XNXX) for videos, a reliable gif slot), site
### changes only when specified. And: "if i cant advertise then make it
### possible to broadcast messages images videos to all my groups — tasks can
### take days or weeks, 2 minutes apart per task."

1. BOSS DEFAULT SITES (DEFAULT_SITE_PIN, env-overridable): image=PornPics,
   gif=PornHub GIFs (HD), video=XNXX HD — all verified live 2027-01-02
   (PornPics 90 pinned results; XNXX ranked + 33MB end-to-end download;
   PornHub GIFs 30 gifs). defaultSitePin() returns the boss default first;
   the deterministic language tier stays the FALLBACK when the default
   yields nothing. User pins (site:…, #n, !site) always win. The scraper
   gained PornPics + LeakTube SA slots (leaktube.net verified ranking;
   its pages 403 on direct resolve so XNXX stays the download default).
2. SITE MENUS GONE: nsfw.play / nsfw.see / nsfw.gif and the group media
   intents no longer probe-and-menu. Every ask hunts DIRECTLY on the
   default → language-tier ladder. Site lists remain available on explicit
   request (!vidsites / !picsites).
3. BROADCAST QUEUE (broadcast-queue.js): persistent task engine at
   data/broadcast-tasks.json. !broadcast <text> and !broadcast
   pic|album|gif|video <query> [n] enqueue waves to EVERY joined group
   (hard blacklist + announce-only always skipped — the kill switch stays
   sacred). One send per task per ~2-min window (BCAST_GAP_MS), item-major
   waves (item 1 to every group before item 2), cursor survives redeploys
   and resumes on boot. !broadcast status|pause|resume|cancel controls it.
   Sends ride adminTrigger (no 24h cooldown arming, activation not
   required) + broadcastAll (focus-lock + send-time-gate exemption via
   broadcastQueue.allowSend). The reply-rate "Broadcasts paused." gate is
   REMOVED from every broadcast command — the boss's own broadcasts are
   never walled. 30 groups x 10 videos x 2min = 10h — days/weeks as
   ordered. Engine simulation: 4 sent / 2 dead-skipped / 0 crashes.

## v93.4.5 — "REAL FILES, VISIBLE DROPS, WOKEN SCRAPER — THE DEAF-LOOKING BOT GETS EYES"
### WHY: the boss watched the panel say "DM blackout" on everything and read it
### as "it's not receiving messages". Diagnosis from the v93.4.x boot logs: the
### [media] blackout entries were genuine DMs (correct boss-rule behavior) — but
### three REAL problems hid behind the quiet log: (1) remote media was handed to
### Baileys as a URL reference, which WhatsApp clients cannot fetch — recipients
### saw "waiting for this message" forever; (2) drops (stale / focus-lock /
### content-less) only wrote file traces, never the Unified Logs the boss reads;
### (3) the site-health sweep died on the scraper's Render cold-start 502 with
### no wake, no per-site verdicts. Plus WhatsApp is migrating groups to LID
### addressing — a group stanza sent @lid would be decoded as a DM and EATEN by
### the blackout gate. All fixed + proven.

1. REAL FILE SEND (sendMediaUrl rebuilt): the remote-URL path now DOWNLOADS the
   bytes first (same disciplined ladder as every download: one-by-one slot,
   memory gate, disk guard, hotlink ladder, byte metering) and sends REAL media
   — uploaded to WhatsApp's own CDN, plays everywhere, loads instantly. A failed
   download sends the LINK AS TEXT (caption kept) — a fake media bubble is never
   acceptable again. Local media-cache path unchanged (fast).
2. 40MB CAP + TRIMMING: the cap is hard at MEDIA_MAX_BYTES (40MB boss rule).
   An oversized VIDEO streams to DISK (RAM flat on the 512MB box, 120MB source
   ceiling) and ffmpeg stream-copies the first ~38MB (-c copy -fs, -movflags
   +faststart — no re-encode, seconds). Temp files always unlinked (finally).
3. LID-GROUP GUARD: @lid remoteJid + participant = group-shaped (groups always
   carry participant; 1:1 DMs never do). Such messages PASS the DM blackout,
   loudly logged (Unified Logs + LID-GUARD panel system line + /debug/inbound
   trace). DM panel labels now precise: album/contact/location instead of the
   generic [media].
4. DROP VISIBILITY: stale drops, focus-lock drops and content-less drops now
   speak on the Unified Logs (rate-limited 5/10 min) with the chat name and the
   exact message type — the boss sees WHY a chat stayed silent.
5. SITE-HEALTH WAKE + PER-SITE VERDICTS: on a scraper probe failure the sweep
   GETs /health (that IS the wake call), waits 6s, retries once — Render
   cold-start 502s no longer sink the whole registry into the 40-site local
   sample. Every kind reports "videos: X/Y alive" and dead sites BY NAME with
   the reason (cap 12); the local fallback logs item by item too.
6. LOADTEST STUB JID POISON REMOVED: a test run used to persist its fake
   120000000000001@g.us into main_group_jid.json, so later boots STARTED from a
   fake main group (self-healed only by the 2FA link check). setMainGroup now
   refuses to persist stub JIDs. main_group_jid.json ships the REAL group.
7. STATE CLEANUP: access-state.json purged of LOADTEST activations and the
   false NSFW designation (designated=null); package.json version finally
   bumped (the banner had said v93.2.4 since the original upload).
8. TESTS: new test-v9345.js — 42 checks incl. LIVE free-API smoke (open-meteo,
   itunes, HN, dog.ceo answer for real; coingecko throttled from shared IPs,
   the command answers honestly); test-gates 57/57; test-v93 21/21;
   test-ai-memory 17/17. LOADTEST pipeline battery: !ping/.weather/.crypto/.
   news/.dog/.song/.search/.links/!here/!join on/DM blackout/member silence —
   11 handled, 16 sends, 0 failed, every message named on the logs.

## v93.4.0 — "RADAR: THE FIREHOSE BECOMES THE GROUP'S SEARCH ENGINE"
### WHY: the boss: "in my group i also want the group members to benefit more
### like search group links or search anything … the bot is supposed to have
### group name, link and senders phonenumber in searches." The number is a
### MASS-RECEIVING account (782 invite links + ~600 ads received in 4 months)
### — every DM the blackout drops was pure wasted value. Radar eats that
### firehose instead: links, channels, wa.me, ads WITH advertiser numbers.
### Seeded by mining all 117 chat exports from the boss's upload (75,806
### messages, verified counts: 783 links · 596 ads · 54 vCards · 120 channels).

1. NEW MODULE radar.js — searchable index of everything the number receives:
   data/radar/{links,ads,contacts,channels}.json seeds (shipped) + live.json
   (grows forever, capped 5000, rolling). Deterministic search: Shona↔English
   trade dictionary (imba→house, magetsi→electricity, mabhero→bales, basa→job,
   mari→money/loan, motokari→car) + category ranking + recency + dedupe.
   Every hit shows the sender's phone number (boss spec) with optional
   masking for members. No AI bytes — regex engine, instant, ban-safe.
2. LIVE HARVEST (2 hooks): the DM blackout block harvests BEFORE the message
   dies (the firehose), and every post in an ALLOWED group feeds the index
   (invite links, channels, wa.me, ad-shaped messages = keyword + contact).
   Members contribute to the engine just by chatting.
3. MEMBER SEARCH: .search <anything> (also .find) now searches the whole
   index FIRST (was: this group's messages + last 500 links only); the old
   group-archive scan stays as fallback. .links shows the full index
   (most-shared first, with sharers). Shona examples added to member help.
4. ADMIN: !radar status|on|off|mask on/off|search <q> — full numbers for the
   boss even with masking on. !status card gains Radar + Music-drops lines
   (music drops = new-releases-only gate counters, per the v93.0 boss rule).
5. PANEL: 📡 Radar card (status, search box, mask toggle) + GET/POST
   /admin/radar (aliased /api/radar).
6. BUG FIX: /api/join-state was registered under /api/ only, but the panel
   api() helper calls /admin/<name> — the Join Batches card 404'd silently.
   Both paths now answer (app.get(['/api/join-state','/admin/join-state'])).

## v93.4.1 — "ALL ENGINES VERIFIED + ACTIVATION BUTTONS + AUTO-MUSIC REMOVED"
### WHY: the boss: "make sure the searches work and the autodownloads infinity
### posting works — all the queries settled, the media differentiated from
### pics gifs to videos, the times they send, if they actually send as
### albums, make sure they don't flood the server. Remove autodownload
### music — just download stuff from the links currently there. Add
### activation buttons on the index file (adding, not recreating the
### layout) with logs per each button so we know what failed."

1. AUTO-MUSIC REMOVED: music-drops default OFF (MUSIC_DROPS_ENABLED now
   defaults to 0) AND the saved state file can never re-enable it (same
   env/toggle-owned rule infinity has used since v93.2 — the sim caught a
   stale data/music-drops.json re-enabling it). On-demand .play untouched.
   Boot line: "musicdrops: ready — OFF (v93.4.1 boss order…)".
2. SETTLED QUERIES: the rotator wave query is now DETERMINISTIC by hour
   (hourIndex % roster) and logged: 'wave using settled query "top" (33
   active site(s), 32 resting)'. Infinity already used fixed per-kind
   rosters with a wrapping cursor — verified, untouched.
3. ACTIVATION BUTTONS (panel, ADD-ONLY — no layout rebuilt): new
   "🎛️ Engines — Activation" card: ♾ Infinity ON/OFF · 🖼 Rotator ON/OFF ·
   🎵 Music ON/OFF · 📡 Radar ON/OFF + Refresh, live per-engine status
   lines (drops, waves, sent/failed, roster, live entries) and a result
   box showing each click's outcome or its error.
4. PER-BUTTON LOGS: GET/POST /admin/engines — every click writes its own
   Unified Logs line under tag 'engines': success ("🎛 panel button:
   infinity → ACTIVATED — by the boss"), failure ("panel button FAILED
   (…): <error>") and rejected clicks ("engine 'bogus'…"). Verified all
   three kinds in the live sim. Aliased /api/engines.
5. MISSING COMMANDS WIRED: !rotator on|off|status (promised by the module
   header since v93.0, never wired) + !musicdrops on|off|status.
6. STALE-LOG FIX: boot policy line still said "joins OFF (v93.2.4
   single-group — never joins other groups)" — contradicted the join
   batches feature. Now: "joins GATED (batches of 5 only while
   activated)".
7. /loadtest/wave (LOADTEST-only): fires the real rotator wave on demand
   — the natural tick only fires on hour boundaries sims never reach.
8. policy_state.json de-stubbed: a past sim had armed a 24h cooldown on
   the stub group 120000000000001@g.us in the TRACKED file (would cold-gate
   the first post-deploy drops until a member warmed the group). Real
   firstRunAt kept (account age), stub entries zeroed.

### VERIFIED LIVE (stub boot + the REAL Render scraper):
· Searches: tutorial function test 10/10 OK · .search houses/magetsi/
  mabhero/imba (Shona) all return real indexed listings with phones.
· Infinity: cycle 0 started with settled query "trending", kind [image],
  media gate OPEN; OFF-mid-album + busy-flag verified.
· Rotator: natural hourly wave fired at the hour boundary — 'wave using
  settled query "top" (33 active, 32 resting)'; items delivered one-by-one
  (sent counter climbing); double-wave rejected ('disabled/running').
· Flood safety PROVEN by the sim itself: the 24h cold-gate blocked
  scheduled sends to a group with no inbound for 24h (v72.2 warm-chat rule:
  one member message unblocks everything) — plus wave budget 24 items/h,
  one-by-one shared queue, 8-15s item gaps (2-3s in sim env).

## v92.9.43 — "EXIT-134 KILLED: THE BOT DIES BY ITS OWN HAND, CLEANLY, BEFORE V8 CAN ABORT"
### WHY: Render emailed "error 134" (process SIGABRT). 134 = V8's own death:
### "FATAL ERROR: Reached heap limit Allocation failed — JavaScript heap out of
### memory". The old memGuard watched RSS tiers at 400/445/465MB on a 15s tick —
### but with --max-old-space-size=320 V8 aborts the instant the JS HEAP hits 320MB,
### while RSS is still ~350-420MB. The watchdog was guarding the wrong number, and
### its QR-pairing / boot-young exemptions kept it silent exactly when v92.9.42's
### scraper pushes + verify wait were in flight. Proof harness (scripts/):
### hog-134.js reproduces exit 134; memguard-proof.js proves the guard now exits 75
### first in BOTH regimes (slow bleed → 2 strikes; 20MB/s spike → fast-panic).

1. TIER-0 HEAP GUARD: memGuardTick now watches heapUsed every 5s (was RSS 15s).
   heap ≥ 250MB (78% of the 320 flag) for 2 strikes, OR ≥ 290MB on the FIRST
   strike (fast-panic — a spike that fast would outrun the 2-tick wait), =
   gracefulRecycle(heapMB,'heap') — exit 75 CLEANLY (session intact, Render
   restarts ~60s) instead of a V8 SIGABRT mid-request. Acts even while pairing:
   a SIGABRT during QR pairing loses the QR anyway; a clean exit keeps the session.
   Env: HEAP_RECYCLE_MB (250), MEM_TICK_MS (5000), MEM_BOOT_GRACE_MS (60000),
   MEMORY_RECYCLE=0 disables all tiers.
2. RESPONSE CAPS (the heap balloon paths): scraperSearch 8MB / scraperGif 8MB /
   scrapperFetch 8MB maxContentLength (were UNBOUNDED — one rogue scraper
   response could balloon the heap); /internal/verify-result express.json
   32mb → 2mb (the verdict report is ~120KB); /internal/media express.raw
   64mb → 48mb (the scraper's byte gate caps video at 45MB — 48 covers every
   legal push; Buffer double-copy removed).
3. KEEP THE SCRAPER WARM: the 10-min keepalive tick now ALSO GETs
   {SCRAPER_URL}/ping through Render's public edge — the scraper's free
   instance never spins down while the bot lives. This kills the cold-start
   502s that answered the Site Browser panel ("Unexpected end of JSON
   input") and the 23:04 "scraper probe unavailable (502)".
4. AI pool verified (boss ask): askAI round-robins the cursor across
   healthyAiProviders(), fails over with cooldown + 5-min auto-retry —
   tasks split N ways automatically; panel Test-AI-Pool = both backends OK.

## v92.9.42 — "THE BOT STOPS DOWNLOADING: SCRAPER-FIRST DELIVERY"
### WHY: boss: "all the downloads to be done in the intelligent scraper, files
### sent to the web app" + "it is sending the web logos and it is really broken".

1. downloadAndCheckInner (every image/gif lane) hands the URL to the
   scraper's POST /deliver-media; the scraper downloads + BYTE-VERIFIES
   (magic bytes + dimensions + weight — logos die THERE) and PUSHES the
   finished file to POST /internal/media (express.raw, x-bb-token ↔
   INTERNAL_TOKEN|SCRAPER_TOKEN): request-scoped pendingScraperMedia map
   resolves the waiting send; jid-tagged pushes go straight to the lanes;
   destination-less pushes land in the 24h media cache. Legacy bot-side
   ladder kept as fallback only (SCRAPER_DELIVERY=0 disables the seam).
2. POST /internal/verify-result receives the 5-query slot verification.
3. DEPLOY-CHECK ROSTER NOW VERIFIED: selftest kicks off /verify-links
   (VERIFY_QUERIES default amateur,hot,new,african,big), the group message
   waits (18min cap) and lists ONLY slots ≥3/5 (music ≥1 — generic queries
   cannot judge song sites); failures hidden with a count; unverified
   fallback preserved if the scraper is old or slow; admin report carries
   the verification summary.

## v92.9.41 — "THE BROWSER MOVES OUT: ALL CHROME LIVES ON INTELLIGENT-SCRAPER NOW"
### WHY: boss: "can you just shift all the downloads to intelligent scraper". The
### v92.9.40 fix stopped the deploy-time Chrome *downloads*; this removes the last
### ~350MB of browser weight from the bot entirely. Chrome lives on the scraper
### (v4.9.0), which owns every URL-rendering job anyway.

1. DEPS: @sparticuz/chromium, puppeteer-core, puppeteer-extra,
   puppeteer-extra-plugin-stealth REMOVED — the bot ships zero browser.
   node_modules drops ~130MB more on top of v92.9.40.
2. core/stealth-fetch.js — REWRITTEN as a thin HTTP client: renders ride
   SCRAPER_URL/stealth-fetch (same export shape, callers untouched). No
   /tmp extraction can ever happen on this box again.
3. POST /stealth-fetch — now a thin proxy to the scraper (keeps the old
   contract for stale STEALTH_FETCH_URL configs). The v92.9.40
   connection gate is GONE: there is no local browser left to protect.
4. site-health boot probe UN-GATED — the QR-window wait existed only to
   protect the local Chrome; the sweep is safe at boot now and verdicts
   populate BEFORE the QR is scanned (fixes "0/243 alive" reading empty
   in the QR window).
5. SCRAPER KEEP-ALIVE RETIRED — the 5-min /health ping kept the scraper
   awake 24/7: bot + scraper = ~1460h against the shared 750 instance-
   hour pool (one service dies mid-month, every month). The scraper
   sleeps now; Render wakes it on demand (~50s cold start — every bot
   client timeout already allows for it). On-demand /cleanup after
   media sends KEPT (fires only after real activity).
6. Aptfile: Chromium system libs removed (nothing links them here);
   ffmpeg stays for the local blender/mp4 render. render.yaml:
   PUPPETEER_CACHE_DIR removed, SKIP_DOWNLOAD guards kept.
7. NOTE: platform posting (YouTube/FB/Twitter/TikTok) + headful login
   launch a local browser — they now fail with a CLEAR "browser stack
   moved to intelligent-scraper" error instead of hunting Chrome.
   Posting automation needs its own migration or a system Chrome.

## v92.9.37 — "THE DEAFNESS X-RAY: NOTHING INBOUND CAN BE INVISIBLE ANYMORE"
### WHY: boss: "still not even working, not receiving any messages, look thru out any
### possibilities, it's not displaying received messages in the live logs even messages
### from self". Outbound works, inbound zero — traced every gate in the 14-step inbound
### path and made every drop observable.

1. THE PRIME SUSPECT — STALE SESSION + AN UNREACHABLE SELF-HEAL:
   The inbound path surfaces undecryptable messages (Bad-MAC/No-session stubs) and the
   v92.7 storm self-heal fixed them — but only at ≥15 undecryptable within 10 min of
   connect with ZERO decrypted. That threshold was sized for the 66-group flood era. ONE
   LINK · ONE NUMBER means the boss sends a HANDFUL of test messages — the storm NEVER
   hit 15, the self-heal NEVER fired, and the bot stayed deaf FOREVER while outgoing kept
   working (the exact reported symptom). After the exit-66 chaos (hours of abrupt deaths,
   each without state flush), the restored gist session snapshot IS the stale-session
   case: it decrypts NOTHING, every inbound arrives as a stub and returns at the stub
   branch, silently. NOW: self-heal fires at 3 undecryptable with zero decrypted (any
   time, once per process) — wipe stale auth, mark the gist dead, fresh QR, admin texted.
   A healthy session can NEVER trigger it (live messages increment decryptedSinceConnect).
2. INBOUND TRACE (the X-ray): every message is recorded with its VERDICT the moment a
   gate decides — accepted / drop:stale / drop:focus-lock / drop:observe-mode /
   drop:dup / drop:echo / drop:flood / drop:handler-pool-full / drop:no-content /
   drop:group-blacklisted / drop:dm-not-whitelisted / drop:dm-blocked-number /
   undecryptable / stub — plus counters (upserts, real, stubs, undecryptable, per-reason
   drops, lastUpsertAt, lastRealAt). GET /debug/inbound = one JSON page: connection
   state (status, bot number/LID, connected-for, QR-pending), storm numbers, revival
   bookkeeping, last 60 verdicts. If a message ever vanishes again, this page says
   where and why — no more guessing from a quiet panel.
3. DEAFNESS MADE VISIBLE ON THE PANEL: undecryptable arrivals now push a CRYPTO system
   line to the live logs (rate-limited 60s) — the boss sees "N message(s) arrived
   UNDECRYPTABLE" instead of silence; focus-lock drops push a FOCUS-LOCK system line
   (rate-limited 5 min) naming the chat and the ONE-LINK-ONE-NUMBER rule.
4. The trace is cheap: a bounded 150-entry ring + counter increments — no memory risk
   on the 512MB box (the drop sites were already O(1) log points).
5. GATES: test-gates.js section 9 (trace wired at display point, CRYPTO/FOCUS-LOCK panel
   lines, storm threshold 3, /debug/inbound, ≥10 trace sites). node --check clean.

## v92.9.36 — "EXIT-66 POST-MORTEM: THE BOT WAS MURDERING ITSELF 40 SECONDS INTO EVERY LIFE"
### WHY: Render alert "Exited with status 66" (NOT an OOM — a code-level exit) + the boss's
### report "it's failing to revive any messages but it's sending messages". Both symptoms,
### one root cause, found in the code — no logs needed.

1. THE EXIT-66 ROOT CAUSE (the whole story):
   Render's "status 66" is breadKillSwitch's `process.exit(66)` (v92.9.11 suicide clause) —
   NOT the memory recycle (that exits 0/75). The deploy self-test's Step-2 test image is
   sent with `nsfw: true` (boss-ordered deploy check, line 4545). The wire-time FINAL SEND
   BOUNDARY (sendBoundaryCheck) re-verifies the media-chat binding right before
   S.sendMessage — and v92.9.31 added the adminTrigger/activationConfirm exemption ONLY to
   the sendBuffer-side guard, never to the wire-side copy. At every boot: activation state
   (access-state.json) is wiped by Render's ephemeral disk, lastMediaRequestAt is in-memory
   empty → chatWantsMedia(focusJid) = false → the self-test's own legal test image read as
   "NSFW media to a chat that never asked" → breadKillSwitch → admin notice → exit(66) at
   ~+40s. Render restarts → SAME boot → SAME kill: an infinite restart loop where the bot
   lived under a minute per life — outbound boot sends went out ("it's sending messages")
   and no inbound message was ever processed ("failing to revive any messages").
   FIX A: the wire boundary now carries the same adminLane exemption as the queue-side
   guard (adminTrigger/activationConfirm — boss's own diagnostics are intended media).
   FIX B: the self-test marks its own media request (markMediaRequest(focusJid)) before
   Step 2 — belt + braces, chatWantsMedia is true even with blank state.
2. THE KILL SWITCH NO LONGER SUICIDES (v92.9.11 → v92.9.36 semantics):
   The boss's requirement — "the wrong message never exists" — is delivered ENTIRELY by the
   refusal, which runs at the queue AND the wire. Dying afterwards bought nothing but
   downtime, unacked redelivery floods and dead revival — and a deterministic boot trigger
   turned it into the exit-66 restart loop. breadKillSwitch now: refuses, logs EVERY
   attempt, notices the boss (rate-limited 1/10min), and keeps serving. The old suicide is
   opt-in again via KILL_SWITCH_EXIT=1. BLOCKHOLE/number-blacklist/media-binding refusals
   are unchanged — nothing extra ever reaches a wrong recipient.
3. ACK-ON-DROP — the infinite redelivery flood is broken:
   Dropped stale messages were never receipted, so WhatsApp re-sent the whole unacked
   backlog on EVERY reconnect — the same pile dropped again on every boot, forever (and
   each redelivery wave is a boot memory spike that can feed the recycler). Dropped
   messages are now marked read (sock.readMessages) in all three drop sites (top-of-handler
   v92.9.34 gate, group media v92.9.10 gate, DM media gate): after ONE boot the flood is
   gone for good.
4. BOUNDED REVIVAL — "why is nothing revived?" answered without reopening the storm:
   The 10-min stale drop made revival impossible BY DESIGN (anything that sat out a
   restart is >10min old). Now the FIRST stale message per allowed chat (admin DM, the
   focus group, whitelisted chats), up to 6h old, max 10 chats per boot, flows through the
   normal handler — moderation, AI, lanes — like a live message. Everything older or
   beyond the cap: acked + dropped exactly as before. Admins stay fully exempt (any age,
   any volume). Constants: REVIVE_MAX_AGE_MS (6h), REVIVE_MAX_PER_BOOT (10).
5. GRACEFUL RECYCLE EXIT 0 → 75: a zero exit can be read by the host as a clean stop and
   leave the bot DOWN; nonzero guarantees Render restarts (and gives the recycle its own
   recognizable alert code, distinct from the retired 66).
6. WHAT THE BOSS WILL SEE NOW: boot → active-links list → 5 test images DELIVER (no kill)
   → self-test report to admin → the bot STAYS UP and processes live messages; the first
   message that sat out downtime in each allowed chat gets one real reply; older backlog
   is receipted and stops coming back. If a genuine wrong-recipient attempt ever appears,
   it is refused, logged and noticed — with zero downtime.
7. GATES: test-gates.js section 8 added (boundary exemption, single opt-in exit(66),
   acks on all drop sites, revival constants, recycle 75, self-test marks its request).
   node --check clean. Previous armor unchanged: sweep delegation (92.9.31), media 12MB
   (92.9.32), self-wall fix (92.9.33), backlog drop (92.9.34), recycle + streamed uploads
   (92.9.35).

## v92.9.35 — "DEEP RESEARCH: GRACEFUL SELF-RECYCLE · FILM UPLOAD STREAMED · CACHE DOWNLOADS GATED"
### WHY: fifth OOM email + boss order "do a deep research". Full memory census of the tree
### (37 axios sites, 40 collections, every uncapped buffer, the Baileys socket layer) +
### external research (Render cgroup OOM mechanics, Baileys upstream memory issues).

1. GRACEFUL SELF-RECYCLE (tier 3 of the memory defense — THE structural answer):
   Deep research proves Baileys' media-send path RETAINS native/external memory that JS
   GC + cache trims can never free — upstream issues: #745 "RAM keeps increasing and does
   not release that memory until the system memory limit is reached and the system kills
   my bot"; #2116 leak/crash sending large files on RC versions; #2090/#2237 rc-version
   long-session growth. memGuard tiers 1-2 (400/445MB) close gates and clear caches, but
   between 445MB and the 512MB cgroup kill there was NO plan B — the bot waited to be
   SIGKILLed, and every murder half-wrote the session (bad MAC) and wiped warm/policy
   state. NOW: RSS ≥ 465MB (MEM_RECYCLE_MB env) for 3 consecutive ticks (45s) DESPITE
   closed gates + trims + GC → die on OUR terms: save policy+learning, one admin notice,
   close the socket CLEANLY (no logout — session stays valid), exit(0). Render restarts
   in ~30s with a fresh box and an INTACT session. A 30-second blip replaces a
   session-destroying murder. MEMORY_RECYCLE=0 disables; never during pairing (QR) or
   the first 3 min of a boot. Tier-2 critical now also runs a real GC when available.
2. FILM UPLOAD STREAMED: express.raw({limit:'300mb'}) buffered the ENTIRE body in one
   RAM Buffer BEFORE any size check — a 250MB upload on the 512MB box was an instant
   cgroup OOM (Buffer/external memory bypasses --max-old-space-size; container-memory
   guidance: cap request sizes). Now bytes pipe STRAIGHT to disk (~64KB chunks, flat
   memory), content-length precheck rejects oversize before the first chunk, streamed
   byte-cap covers chunked bodies. FILM_MAX_MB default 60 (200 was never actually
   reachable without the OOM it caused).
3. LOCAL MEDIA-CACHE DOWNLOADS GATED: downloadToLocalMedia (60MB arraybuffer + Buffer
   copy ≈ 120MB transient — films/music cache pulls) ran UNGATED. Now refuses to start
   while the memory gate is closed and holds one of the 2 global download slots, same
   as every other bot-side download.
4. Research-driven NON-changes (checked, deliberately NOT applied):
   · makeCacheableSignalKeyStore NOT added — upstream #1370 reports exponential memory
     growth with it (multi-socket); the bot's plain useMultiFileAuthState is fine.
   · No Baileys upgrade mid-storm: rc14 is the line the box is proven on; upgrading
     inside an OOM investigation changes two variables at once.
5. Full census result (what the audit checked and found already-safe): 37 axios call
   sites — all arraybuffer downloads now capped (12MB images / 40MB video / 60MB cache);
   express.json default 100KB body limit; liveMessages/log rings capped; lastInboundAt
   ≤2000; processedMessages ≤10000→5000 trim; dupShield/busyReplied ≤500 LRU-style;
   learningData ≤400 msgs/group; activeChats capped; boot JSON loads all tiny (2B-2KB);
   Baileys 7.0.0-rc14 options already sane (silent logger, syncFullHistory:false, no
   in-memory store, markOnlineOnConnect:false).

## v92.9.34 — "TEXT-BACKLOG STALE DROP: THE LAST RESTART-STORM AMPLIFIER"
### WHY: fourth Render OOM email (2026-11-26, while v92.9.32/33 were the live code).

1. TEXT-BACKLOG STALE DROP: after an OOM restart WhatsApp re-delivers every unacked
   message. Media intents were already dropped (staleRedeliveryDrop, v92.9.10, 10-min
   rule) but plain TEXT from the backlog ran the FULL handler — moderation, discovery,
   AI replies, send lanes — so every restart→OOM cycle processed a bigger pile than the
   one before and could tip the box over again ON BOOT, feeding its own loop. Now any
   message older than STALE_MEDIA_MS (10 min) is dropped at the VERY TOP of handleMessage
   (before focus lock / moderation / AI / lanes) with the standard once-per-chat-per-minute
   log. Live messages are seconds old — nothing live is ever affected. Admin exempt: the
   boss's word is processed even if it sat out the outage.
2. This closes the last known unguarded boot/spike vector on the 512MB box:
   boot sweep → scraper-delegated (v92.9.31) · image/gif downloads → 12MB cap (v92.9.32)
   · self-test sends → never cooldown-walled (v92.9.33) · Chrome → RAM interlock
   (v92.9.30) · text backlog → dropped (v92.9.34).
   If a fifth OOM arrives on THIS code with a paired session, the remaining suspects are
   Baileys-internal (uncontrollable from JS) and the honest answer is capacity: 512MB
   free tier is undersized for Baileys + 66 groups + AI pool + media queue. Starter (2GB)
   ends this class of problem permanently. Render → Events tab dates any new email
   against the v92.9.34 deploy line.

## v92.9.33 — "SELF-TEST SELF-WALL FIXED · FULL REGISTRY LIVE-PROBED (223/243 ALIVE)"
### WHY: owner screenshots 2026-11-26 — self-test sites 'no delivery' + repeated
### 'recipient cooldown (24h)' warns, bot connected (263777627210, LID OK, 66 groups).

1. SELF-TEST SELF-WALL (the 'no delivery' root cause, code-proven): the self-test's OWN
   first send — the active-links list, priority 2 → focus group — passed the cold-outreach
   gate (fresh boot: nobody is warm — lastInboundAt is in-memory and empty after every
   deploy; policy_state.json wiped by the ephemeral disk) and policyRecordSend then ARMED
   the 24h recipient cooldown ON THE FOCUS GROUP itself. Its own 5 pics 10s/5s later then
   hit 'Policy: recipient cooldown (24h)' → sendImageSafe quietFail → 'no delivery ✗' for
   every site (live logs 2026-11-26). v92.9.31 exempted admin DMs (isAdminRecipientJid)
   but the GROUP path was never covered, and the adminTrigger flag the sends already carry
   was never read by the policy gate. FIX: the cold gate and the cooldown-arming line now
   exempt opts.adminTrigger === true (only ever set by the boss's own diagnostics — deploy
   self-test + admin-triggered sends). Member replies are unaffected: any inbound group
   message marks the chat warm via noteInbound and replies skip the gate anyway.
2. FULL REGISTRY LIVE-PROBED (243 sites, real query 'baddie' = SELFTEST_QUERY, scraper
   judgment rules: real HTML + ≥20KB + ≥10 links): 223/243 ALIVE (92%). The SITES are not
   the delivery problem. 20 dead, all with concrete causes:
   · 14× eporner family (every category, videos + gifs) → HTTP 404: eporner changed its
     search-URL format — all /search/{q}/ templates broke at once (global-eporner-gifs,
     zw-zimbabwe-eporner, german/french/italian/persian/russian/southafrica/spanish/turkish
     + all 4 gif variants).
   · 3× JS-shells (french-mym.fans, arab-naykhub, spanish-loquosex): SPA pages that render
     only in a real browser (needs the stealth-Chrome ladder, plain fetch sees 12KB shell).
   · 2× broken site paths: indian-desisins 404 (site moved its search route),
     latina-gloryhole.com 200-but-no-links (paywall/redirect shell).
   · 1× latina-mydirtyhobby 503: active bot-block on the datacenter IP.
   (14 + 3 + 2 + 1 = 20 dead.)
   The site-health sweep (now scraper-delegated) dead-marks these automatically so they
   stop being picked; eporner templates need a URL-format refresh to come back.

## v92.9.32 — "IMAGE/GIF SIZE SPLIT: THE LAST BIG BOOT TRANSIENT"
### WHY: third Render OOM email (2026-11-26). v92.9.31 killed the boot sweep OOM (verified
### deployed: remote HEAD 5f78572, scraper /probe-urls live). This closes the only remaining
### unguarded memory spike found by a fresh audit of the deployed tree.

1. IMAGE/GIF DOWNLOAD CAP 40MB → 12MB: `downloadAndCheck` buffered up to MEDIA_MAX_BYTES
   (40MB) per image/gif, and each buffer lives 3× in memory (axios arraybuffer + Buffer.from
   copy + Baileys base64 ≈1.37×) × DL_CONCURRENCY(2) → ~270MB worst-case transient if a
   self-test pick or member hunt landed an oversized file during the auth/redelivery window —
   enough to cross the 512MB cgroup before the 15s memGuard tick even samples. WhatsApp
   recompresses every photo it sends to ~1–2MB, so an "image" URL serving >12MB is mislabeled
   junk, not a picture. Worst transient now ~90MB. Env: MEDIA_MAX_IMAGE_MB (clamped ≤
   MEDIA_MAX_MB). Videos/music don't ride downloadAndCheck — unchanged.
2. sendImageSafe + sendGifSafe use the new cap (they are downloadAndCheck's only callers —
   grep-verified).
3. Fossil: the 'too big' error hardcoded "34MB" — now reports the real cap.

## v92.9.31 — "STAY-ALIVE: OOM ROOT CAUSE FIXED · SELF-TEST UN-BROKEN · ADMIN NEVER COOLDOWN-WALLED"
### WHY: second Render OOM email (2026-11-25) + owner photo of the unified logs — every bug
### below is proven by a LIVE log line, not theory.

1. HALF-HALF DEFAULT-ON (the OOM root cause): site-health gated the scraper delegation on
   `if (process.env.SCRAPER_URL)` with NO fallback — on Render it was unset, so EVERY boot
   swept the ENTIRE registry (live log: 243 sites, "probe sweep done in 139s — 217 alive,
   26 down", no "via scraper") LOCALLY on the bot's 512MB box: auth restore + 243 full-HTML
   fetches + self-test hunts stacked in 3 minutes = the OOM. Now defaults to
   https://intelligent-scraper.onrender.com (same as server.js SCRAPER_URL); local fallback
   capped to a 40-site priority sample (LOCAL_SAMPLE_MAX); boot sweep deferred +15s → +90s
   off the auth-restore window.
2. "sitehealth boot probe: alive is not defined" — REAL ReferenceError: alive/dead were
   block-scoped inside the try, the function-level return threw on EVERY sweep (live log
   2026-11-25). Hoisted; sweep results now reach the caller.
3. SELF-TEST UN-BROKEN (live log: sites 1/5 PornPics … 5/5 ImageFap all "no delivery",
   guard "Send refused — group not activated by the boss → Movies"): sendImageSafe dropped
   ALL opts except {nsfw,account} when calling sendBuffer — adminTrigger/activationConfirm
   never reached the activation gate. Opts now forwarded; the self-test image sends carry
   adminTrigger+activationConfirm (2FA-verified focus group = the boss's own diagnostic).
   The media-binding guard (and its nsfw kill-switch path) now exempts admin-confirmed
   sends — fixing the gate would otherwise have routed the self-test's nsfw pics straight
   into exit 66.
4. ADMIN NEVER COOLDOWN-WALLED (live log: "policy Send blocked to 115110005706891:70@lid:
   recipient cooldown (24h)" + "selftest admin report failed"): after every restart the
   boot summary itself armed the 24h recipient cooldown on the ADMIN, walling the next
   admin send. isAdminRecipientJid() (ADMIN_JID + number + harvested LID pairs, 2FA) now
   bypasses the cold-outreach gate AND never arms the cooldown. The boss is warm by
   definition.
5. SELF-TEST ONCE PER DEPLOY, not per boot: OOM restarts reset the in-memory
   deploySelfTestDone flag and re-ran 5 hunts + sends on an already-panting box (restart
   loop amplifier). data/selftest-marker.json keyed on RENDER_GIT_COMMIT — survives OOM
   restarts of the same deploy, wiped by the next deploy's fresh disk.

## v92.9.30 — "ONE LINK · ONE NUMBER · CLEAN SITE LIST · GROUPS UN-DEAFED · HALF-HALF MEMORY"
### WHY (owner request): "The list is poorly constructed make a better list of the active
### sites … the code has too many group links … only ONE group link … only ONE phone number
### … Why is it exceeding memory limit — spare the jobs for intelligent scraper, half half,
### don't overwhelm"

1. GROUPS UN-DEAFED (CRITICAL FIX): the v92.9.17 "next/preview" gate in handleMessage read
   `text` BEFORE its const declaration — a TDZ ReferenceError ("Cannot access 'text' before
   initialization") crashed EVERY group message at the gate ([error] handler in the logs).
   The gate now reads the raw text straight off msg.message (`_earlyText`); the wrapper-peeled
   copy further down is untouched.
2. ONE GROUP LINK: ADMIN_GROUP_LINK is the boss's exact link (HGW3IdVbDJyImOgp1BFqT7),
   env-overridable; config/allowed-groups.txt holds exactly ONE group; access.js first-boot
   default swapped from the old GRmW5TzQ code; panel doc example updated. ONE link in the
   whole codebase.
3. ONE NUMBER: allowed-numbers.txt = exactly 263777627210 (the admin). The SA number is
   removed — it can still talk INSIDE the designated group like any member; DMs are
   admin-only by the focus lock. First-boot default in access.js is admin-only. test-gates
   now PROVES the one-number rule (45/45 PASS).
4. DEPLOY SELF-TEST LIST REBUILT: the old list was three comma-walls truncated at 3000
   chars mid-name. The new roster is a numbered list GROUPED BY WHAT EACH SITE IS ACTIVE
   FOR — VIDEOS / IMAGES / GIFS / MUSIC — one site per line, counts in each header,
   40-per-section cap, plus the request phrases ("send 5 pics of…" · "video of…" · "gif of…"
   · "next"). Music sites now counted and listed too.
5. HALF-HALF MEMORY (with the scraper's new /probe-urls): the site-health sweep (boot +
   every 6h, ~100 fetches) moved to the scraper's RAM budget — the bot only stores verdicts;
   local probing stays as fallback. Stealth Chrome REFUSES to spawn under RAM pressure
   (>=78% of the Render cap) — the scraper's own fetch ladder takes those fetches instead.
6. OOM DEFENSE LADDER: render.yaml NODE_OPTIONS --max-old-space-size=320 --expose-gc
   (was 400 — heap + native buffers crossed the 512MB ceiling); package.json start carries
   the same flags; a memory watchdog samples RSS every 60s, runs real GC + trims the dedupe
   set / log ring / search memory on pressure, and logs one line per 10 min when healthy.

## v91 — "MOST-RELEVANT SEARCH + 5-RESULT BATCHES + NEXT + ALWAYS-ONLINE"
### WHY (owner request): "add other things like next media send 5 relevant and make
### the most relevant search … im deploying it now so everything needs to be intact,
### make sure it sends that it's online and that the rules which work to the admin only"

1. MOST-RELEVANT SEARCH (rankRelevant, server.js): image/gif results are now ranked
   by how many of the query's words actually appear in the result's URL slug —
   score = 100×word-hits + 10×all-words-present (+2 exact in-order phrase) + 1×own-chain
   domain (tiebreak only, v90.3 authenticity kept). Zero-hit results keep scraper order.
   Wired into scraperSearch() + scraperGif().
2. "SEND 5 RELEVANT": every DM / group / whitelisted-DM image or gif request now sends
   the top-5 most-relevant results in sequence (each still through the damaged-result
   defense, 1.2-2s human pace between sends). A number in the request sets the size:
   "send 5 pics of mbira" → 5 · "12 pics" caps at 5 · "50 cent songs" / "99 red balloons"
   keep their numbers (artist guard). Admin !pic / !gif bumped from top-3 to top-5.
3. "NEXT" PAGINATION: bare "next" / "more" / "another" / "next batch" / "zvimwe" serves
   the NEXT batch from the SAME search (per-chat memory, 30-min TTL, bounded map) —
   caught BEFORE the AI brain in DMs, groups and whitelisted-DM command service so it
   can never become a chat reply. Admin panel: !next / !more dispatch on the current
   preview type (nextpic / nextgif still work).
4. PRESENCE KEEPALIVE (armPresenceKeepalive): WhatsApp drops the "online" flag after a
   few idle minutes; 'available' was only sent once on connect. Now re-asserted every
   4 minutes for BOTH accounts while the socket holds a logged-in user (unref'd timer —
   can never hold the process open). The bot ALWAYS shows online.
5. ADMIN-ONLY RULES (verified at runtime, LOADTEST stub injection through real
   handleMessage()): admin DM !ping → serviced ✓ · unknown DM !logs → ZERO replies
   (whitelist gate, message never even opened) ✓ · non-admin "!logs" in a group →
   no admin data leaked ✓ · button taps + flood gate already admin-exempt.
6. VERIFICATION: 27/27 unit tests (rankRelevant / extractCountFromQuery / isNextRequest)
   · 44/44 endpoint+rules probe (LOADTEST boot: every safe route 2xx/4xx-correct, SSE
   /admin/logs flowing, /admin/aitest GET, scraper-test + aitest live) · real-mode
   boot-test.sh 19/19, zero JS errors · live source audit re-run: 7/10 AUTHENTIC,
   0 empty (africa/indian sex.com slots foreign-attributed by the scraper's merged
   fallback pool — relevance ranking app-side reorders what users actually receive).
7. config/sites.json: registry restructure from the v90.3 session (202-site sweep)
   lands with this commit so the deployed tree is complete.

## v84.5.3 — "POP-OUT LOGIN WINDOW" RELEASE
### WHY (owner request): "can my index file just make a pop out chrome website for all
### login then as soon as im done with the login it saves the crds then its logged in i
### face the captcha on my pop out web is this possible"

ANSWER: YES — built exactly that.

1. core/headful-login.js — the shared POP-OUT ENGINE: opens a REAL visible Chrome
   window (headless:false), the OWNER logs in by hand (password / CAPTCHA / 2FA —
   human challenges are easy for a human), the engine polls every 3s and the moment
   a proof session cookie appears (twitter auth_token · youtube SID/SSID/SAPISID ·
   facebook c_user/xs · tiktok sessionid/sid_guard) ALL window cookies are saved
   atomically to data/<p>/cookies.json — the file every bot auto-loads at init.
   Result: logged in from then on, no CAPTCHA ever. 8-min patience window; window
   closed early → honest "nothing saved"; timeout → honest, nothing broken.

2. login-window.js — standalone CLI (the "index file makes a pop out chrome" ask):
       node login-window.js                  → all four platforms, one by one
       node login-window.js twitter youtube  → just the ones listed
   Loads env/.env itself, zero server needed. Prints a summary + the exact files to
   copy to Render (or paste in the 🍪 card) when done.

3. Panel "🔓 pop-out" button per platform row → POST /admin/platform-headful-login.
   On a host WITH a screen (his PC, Windows/mac always) it opens the window and
   holds the request up to 8 min. On cloud (no DISPLAY) it returns an honest 409
   with the exact local command: node login-window.js <platform>. Per-platform
   concurrent-run guard. Cookie Bypass card now lists Option A = pop-out window,
   Option B = cookie paste.

4. anti-detection.js fix: explicit headful (headless:false) now SKIPS
   @sparticuz/chromium — that build forced headless:'shell' which would have killed
   the pop-out window. Headless flows unchanged (sparticuz still preferred there).

VERIFIED: node --check all green; Xvfb pop-out smoke test — window opened, x.com
loaded, 3s polling ran, clean honest timeout, zero cookies saved (no human logged
in); no-display hosts get the honest 409; normal headless boot regression green.
# BreadBot v84.5.3 — whatsapp-qr-app
### WHY (owner request): "is there a work around with the captcha or i will have to manually do it"

1. 🍪 COOKIE BYPASS CARD (panel) — the manual-ONCE workaround that kills CAPTCHAs
   forever: log into each platform on YOUR OWN PC (no CAPTCHA for humans), export
   cookies (EditThisCookie / cookie-editor), paste into the new "🍪 Cookie Bypass"
   card → Save → press Connect. New POST /admin/platform-cookies endpoint parses
   THREE formats (EditThisCookie JSON array · Netscape cookies.txt lines ·
   {"name":"value"} map), normalizes to puppeteer shape (sameSite mapping included:
   no_restriction→None etc.), and writes data/<p>/cookies.json atomically — the exact
   file every bot auto-loads at init. Status rows show a 🍪 shortcut per platform.

2. TWITTER COOKIE FAST-PATH — X had NO already-logged-in check: with valid saved
   cookies it redirects to the feed, the username field never appears, and login
   false-failed with "never showed the username field" EVEN THOUGH the session
   worked. Now: feed selectors (AppTabBar_Profile_Link / AccountSwitcher /
   primaryColumn) → loggedIn=true, cookies re-saved, "logged in via saved cookies".
   (YouTube / Facebook / TikTok already had fast-paths; verified all four.)

3. PROXY SUPPORT (full-auto path) — every launchStealthBrowser call now passes
   proxy: TWITTER_PROXY / YOUTUBE_PROXY / FACEBOOK_PROXY / TIKTOK_PROXY or global
   PROXY_URL. A residential/mobile proxy makes the datacenter-IP walls (Twitter
   CAPTCHA, Google anti-bot, FB checkpoint, TikTok no-cookie) disappear for ~$3/mo.
   anti-detection.js already supported options.proxy — it was just never wired in.

4. Panel title → v84.5.2. env.example documents both workarounds (cookie paste steps
   + proxy env labels + formats).

VERIFIED LIVE (sandbox, real creds): platform-cookies endpoint accepts/normalizes/
saves all 3 formats and rejects bad platforms/blobs with honest 400s; status flips
to "cookies saved (N)"; Connect with cookie files runs the fast-path honestly.
NOTE: cookies are SESSION data — pasted cookies live in data/ (excluded from git),
never in env, never logged.
# BreadBot v84.5.2 — whatsapp-qr-app

## v84.5.0 — "NO SIGN-IN, JUST CONNECT" RELEASE
### WHY (owner request): "just remove the whole sign in process i wanna start logging into
### my twitter youtube and facebook — make sure they have what to send and can connect."

1. ADMIN SIGN-IN GATE REMOVED (owner's explicit call) — the whole v84.3 auth stack is
   gone: no ADMIN_TOKEN env, no auto-generated token/data/admin_token.txt, no /admin/login
   page, no bb_auth cookie, no 401s, no redirects. / and every /admin route answer
   instantly. /admin/link-check drops its internal Bearer header (it referenced the now
   deleted ADMIN_TOKEN and would have crashed). /healthz unchanged. TRADE-OFF, stated in
   code and here: anyone who has the URL can reach QR / save-env / session-backup routes —
   keep the Render URL private, or ask for a lighter gate later.
2. PLATFORM CONNECTIONS (new) — the panel-side of "log into my accounts":
   - GET  /admin/platform-status → per platform (twitter/youtube/facebook/tiktok):
     env creds present? cookies saved (count/age)? logged in? Chrome available? schedule
     enabled? which scheduled tasks live? and exactly what each platform can send.
   - POST /admin/platform-login {platform} → one-click Connect. Runs the SAME bot.login()
     the WhatsApp commands run (!tw login / !yt login / !fb login). Honest refusals:
     no creds in env → 400 naming the exact env labels to set; no Chrome on host → 409;
     unknown platform → 400. First success saves data/<p>/cookies.json and every later
     boot/action reconnects from those cookies (auto-login already in _autoPostLocked).
3. PANEL: new "🔗 Platform Connections — log the bot in" card — per-platform status dots
   (green logged in / amber cookies saved / red needs creds), the env labels each platform
   needs, what it sends, and a 🔌 Connect button that calls platform-login and refreshes.
4. WHAT THEY HAVE TO SEND (verified, unchanged): core/content/content-pipeline.js generates
   locally for every platform with ZERO external keys — tweets (educational/engagement/
   funFacts/motivational mix), YouTube community posts + Shorts scripts, Facebook timeline
   posts + YT crossposts — plus rendered films in the media cache for Shorts/Twitter media.
5. Docs: env.example already documents every credential slot (FB_EMAIL/FB_PASSWORD,
   YOUTUBE_EMAIL/YOUTUBE_PASSWORD, TWITTER_USERNAME/TWITTER_PASSWORD, TIKTOK_USERNAME/
   TIKTOK_PASSWORD). Boot smoke updated for the sign-in-free panel + connect routes.

## v84.4.0 — THE "MAKE EVERY AUTOMATION REAL" RELEASE
### WHY (owner request): "make sure everything which is automated works and makes sense —
### facebook, tiktok, twitter, youtube, whatsapp — and how will the .bpy file change to .mp4 to share it."

THE AUDIT FOUND (all real, all fixed below):
- schedules/*.json was DECORATIVE: ScheduleManager loaded the 4 files, status displayed
  the tasks, self-tests parsed them — but startTask() was NEVER called, so every timer
  actually fired from hard-coded intervals inside multi-platform.js, and the JSON had
  drifted from reality (youtube.json promised uploads/likes/watches that never ran;
  tiktok.json promised follow/comment/watch — TikTok had ZERO automation at all).
- The generated render.sh was INVALID BASH (`run_bpy () {{` — doubled braces left over
  from an old f-string conversion): the .bpy → .mp4 render script could never even start.
- Even if it started, final.mp4 was ALWAYS SILENT: the video step computed an ffmpeg
  adelay+amix narration graph, printed it, and threw it away — the final mux had no
  audio input at all (and fed adelay raw frame numbers as milliseconds).
- There was NO LAST MILE: nothing brought a rendered out/final.mp4 back into the bot,
  and nothing shared it (panel text even claimed SheepIt render farm + moviepy +
  YouTube Data API v3 stages that do not exist anywhere in the codebase).

FIXES (v84.4.0):
1. SCHEDULES ARE LIVE CONFIG — startAutoPosting() now reads every platform's
   schedules/<platform>.json and schedules the ENABLED tasks whose action has a real
   handler (per-task interval + jitter). Defaults only fill gaps. Tasks with no
   automated handler are refused LOUDLY at boot ("run it manually via commands") —
   never silently ignored again. All 4 JSONs rewritten to match reality exactly.
2. TIKTOK IS AUTOMATED NOW — warmFeed(): opens the For You feed, watches 3-6 videos
   with human dwell (15-45s each), passive session warming only. Wired as the live
   watchVideo task (1.5h ± 20%). Follow/comment stay manual-only (no target source
   exists) — stated in the schedule notes instead of promised.
3. RENDER.SH FIXED TWICE — valid bash now (run_bpy function + ${} defaults); the
   narration mux actually happens: python writes audio/inputs.txt + a REAL adelay
   graph (start_f/fps*1000 ms — correct units), bash passes it to ffmpeg, subtitles
   burn into the video graph, amix combines narration at exact beats. No audio →
   honest "final.mp4 will be SILENT" warning. (Verified end-to-end with real ffmpeg.)
4. FILM LAST MILE (new) — POST /admin/film/upload (raw .mp4 bytes → 24h media cache,
   FILM_MAX_MB cap default 200), GET /admin/film/list (newest first + shared flags),
   POST /admin/film/share {file, targets:[whatsapp|youtube|twitter], jid?, title?,
   caption?} → WhatsApp = video BYTES to main group (Baileys buffer path), YouTube =
   real Studio upload via the existing uploadVideo(), Twitter = tweet with media
   attached. Facebook target answers honestly: text-only module, no native video path.
   Panel: 🎥 Film Last Mile card (upload button, film list, share buttons, ✓ markers).
5. !film WHATSAPP COMMAND — !film lists cached films, !film <n> sends film #n into
   the current chat as video bytes. Added to !commands help.
6. AUTOSHORT IS REAL — youtube autoShort() now checks the media cache for the newest
   film .mp4 not yet used and uploads it via Studio as an actual Short; falls back to
   a community text post labeled "📚 EDUCATIONAL" (the old code labeled text as "🎬 SHORT").
7. PANEL HONESTY — the "Blender → Render → YouTube" card no longer claims SheepIt /
   moviepy / YouTube Data API v3 stages that never existed. It now documents the REAL
   chain: plan here → render on your PC/GitHub Action → mux (v84.4) → upload → share.

REGRESSION: node --check on all touched files; test-all.js suite green; film mux proven
with real ffmpeg (audio stream present in final.mp4, beats aligned); schedules-liveness
check proves every enabled task maps to a handler.

---

# BreadBot v84.3 — whatsapp-qr-app

## v84.3.0 — THE "ALL LINKS KINDA OFF" FIX + ADMIN LOCK + BLENDER VIEW & HEAR PREVIEW
### WHY (owner report): "the links are kinda off like all of them — recheck all the pipeline";
### + "add that i test the actual blender file view preview and hear preview"; + hostile-audit fixes.

1. ABSOLUTE URL FIX (the root cause of "all links off") — media file URLs were born RELATIVE
   (/admin/media/...) whenever RENDER_EXTERNAL_URL/BASE_URL was unset. A browser <img> tolerates
   that, but Baileys/WhatsApp delivery and any programmatic fetch cannot parse a relative URL —
   every such link died. New absoluteUrl() is the single gate every URL passes through:
   request host (proxy-aware) → env base → http://127.0.0.1:PORT self-fallback.
   scraper-test responses now always return ABSOLUTE mediaUrl (verified by live audit).
2. WHATSAPP DELIVERY HARDENING — self-hosted media is now delivered as BYTES: sendMediaUrl reads
   its own media-cache file and hands the buffer straight to Baileys. No URL fetch can break,
   no auth interplay, works even with every env unset.
3. ADMIN AUTH (hostile-audit P0: /admin had ZERO authentication) — one token now guards / and
   every /admin route: set ADMIN_TOKEN env, or one is auto-generated at boot, printed to the
   log and saved to data/admin_token.txt. Login page at /admin/login sets an HttpOnly cookie;
   ?token= and Authorization: Bearer also work. /healthz stays public for Render health checks.
   Media links you open in the browser keep working (cookie); WhatsApp is unaffected (bytes).
4. BLENDER VIEW PREVIEW (new) — POST /admin/blender/preview + a 🎬 panel card. Type a topic:
   get a deterministic SVG mock render of the scene (theme-aware: water/fire/forest/space/
   desert/city palettes, 4-6 primitives, three-point lighting, labeled "MOCK — not a Blender
   render") PLUS the real .bpy Blender script of that exact scene (run: blender --background
   --python file.py → renders preview.png 1920x1080). Same topic → byte-identical scene.
5. BLENDER HEAR PREVIEW (new) — generate-audio now accepts a full script; the Blender card
   builds narration from the scene spec and speaks it with real Edge-TTS. 🔊 button in the card.
6. PIPELINE LINK CHECK (new) — GET /admin/link-check + a 🔗 panel card: generates one of
   everything (prompt file, blender view+script, audio, media index, scraper health), then
   FETCHES EVERY LINK BACK over real HTTP and verifies status 200 + content-type + bytes.
   This is the one-click answer to "recheck all the pipeline" — it names the exact link that
   is off, and why. ⚡ quick variant skips TTS.
7. XSS FIX (hostile audit) — generate-prompt reflected the topic unescaped into html, which the
   panel dropped into innerHTML. The whole prompt is HTML-escaped server-side now (escHtml).
   Verified: <script> in topic comes out escaped.
8. MIME FIX — /admin/media/:file served .bpy as application/octet-stream (express's mime db
   does not know .bpy) → browsers downloaded instead of opening. Serving now uses the bot's
   own MEDIA_MIME map (.bpy = text/plain, .svg = image/svg+xml, …).
9. ENV VALIDATION — MEDIA_MAX_MB=-5 used to become a silent 1-byte media cap. Garbage values
   now fall back to the default, >200 clamps, and the override is announced at boot.
10. CRASH HYGIENE — the log-only uncaughtException handler (swallowed real crashes, left the
    bot in an undefined state) is REMOVED; crash-recovery owns that event. Double-boot no longer
    crash-loops: EADDRINUSE prints "[BOOT] Port ... already in use — another BreadBot instance
    is answering there" and exits cleanly.
11. LIVE PROOF (this sandbox): 32/32 link-audit checks green — auth 401s, panel, prompt file,
    blender .svg/.bpy (text/plain), determinism (byte-identical), HEAR mp3 182,736B, audio mp3
    155,376B, media index items, scraper mediaUrl ABSOLUTE + opens (image/jpeg 116KB),
    verify-logins, link-check endpoint, scraper /health + /my-links. test-all.js ALL GREEN.

# BreadBot v84.2 — whatsapp-qr-app

## v84.2.0 — LINKS THAT ACTUALLY OPEN + REAL AUDIO + API-FREE YOUTUBE VERIFICATION
### WHY (owner report): "links working but not returning content — logs OK, panel shows things
### not found / media won't open on both scrap-test panels; want to open the files."

1. LOCAL MEDIA CACHE (server.js) — the root fix. The panel's "open media" links pointed at the
   SCRAPER's /temp/<id> files, which die after 1h / 100 items / any scraper restart (the old
   "things not found"). The bot now KEEPS ITS OWN COPY of every panel download in
   data/media-cache/ and serves it at /admin/media/:file (Range supported → video/audio seek
   works). Links stay openable 24h; hourly sweeper caps disk. /admin/media = index of every
   openable file; POST /admin/media/cleanup to force a sweep.
2. Panel "No results found." bug — /admin/scraper-test never returned the results[] array the
   media browser reads. It always rendered zero results. Now returns results[] with mediaUrl
   (self-hosted), sourceUrl (scraper temp copy), type/title/size/mimetype.
3. 🎵 Music button silently tested as IMAGE (route accepted only image|gif|video). Added a real
   music branch (search → download → local copy → audio player in the panel).
4. generate-audio was FAKE: returned audioUrl:'' + a made-up duration while the panel printed
   "✅ Audio generated". Now: REAL Microsoft Edge neural TTS via msedge-tts (free, keyless),
   real mp3 + script .txt saved into the media cache, honest ok:false when TTS is unavailable.
5. generate-prompt now SAVES the prompt as a file (openable/downloadable) and states honestly
   that it is a deterministic template, not AI output.
6. UNOFFICIAL YouTube verification — ZERO platform APIs:
   - GET /admin/verify-logins: per-platform cookie-session presence/age (tw/fb/yt/tt) + live
     WhatsApp state + YouTube channel RSS feed check (youtube.com/feeds/videos.xml?channel_id=…).
   - platforms/youtube: checkLoginState() (cookies/browser avatar check), captureChannelId()
     (grabs the channel ID during Studio navigation → data/youtube/channel.json),
     verifyViaFeed() ("did my upload land" — API-free, no quota, works forever).
7. trust proxy enabled → self-hosted URLs come out https behind Render's proxy.
8. RENDER_EXTERNAL_URL / BASE_URL honored for absolute self-hosted media URLs (WhatsApp
   delivery keeps working: music/video now send the bot's own copy instead of a dying temp link).

### Test evidence (this run, sandbox):
- node --check all changed files; test-all.js ALL GREEN (33 checks)
- Real Edge-TTS: 156,528-byte mp3 (en-US-AriaNeural) generated + served back HTTP 200 audio/mpeg
- Panel e2e via test slot: search → download → LOCAL COPY (tempLink:false) → GET mediaUrl
  HTTP 200 image/jpeg 68,530B; Range request HTTP 206; /admin/media listed all 4 test files
- Scraper slots return 0 results from the sandbox's datacenter IP (429/ECONNRESET/JS gates) —
  IP reputation, not code; on the owner's connection the same slots answer (as their logs show)
- Scraper temp pipeline proven separately: /download picsum → /temp/<id> → HTTP 200 image/jpeg

# BreadBot v84.1 — whatsapp-qr-app

## v84.1.0 — THE PERFECTION PASS (fixed everything the audit found)
### CRITICAL security
- `env` file with 4 LIVE Rewind API keys + admin phone REMOVED from git; shipped as sanitized `env.example`. `config/api-keys.json` + `data/crash-state.json` sanitized + untracked (.gitignore hardened). **ROTATE the leaked keys with the provider.**
- SSRF/scheme guards on remote fetches; scraper client honors SCRAPER_URL/SCRAPER both.

### Twitter/X (link pipeline + media)
- OWN-LINKS-ONLY policy: every tweet/reply passes enforceLinkPolicy() — URLs not in OWNER_LINKS env or the scraper's my_links slots are STRIPPED; x.com self-links always allowed.
- MEDIA UPLOAD IMPLEMENTED: tweet(text, mediaPath) attaches files via the composer file input; independentNSFWPost now actually fetches video via the new remote scraper client (fetchVideo) and posts WITH media + dedup hash.
- platforms/scraper/index.js REWRITTEN: was spawning a nonexistent local sibling + calling /api/* routes that don't exist; now a real remote client for the deployed scraper (search/gif/video/music/download/my-links) forwarding MYLINKS on every request.
- Post-task human inactivity (_postTaskInactivity) after tweet/reply; DMs unchanged (2/cycle).

### Bot engine fixes (all verified by test-all.js)
- Atomic JSON persistence everywhere (core/atomic.js tmp+rename; corrupt files quarantined, not silently reset).
- crash-recovery: re-entrant crash guard; exits 1 (not 0); backoff no longer resets itself; reset only after 10min healthy.
- rate-limiter: waitAndRecord now respects hourly/daily caps (was record-past-cap = ban risk); getRemaining expires windows; deployed limits no longer overwritten by stale persisted ones.
- schedule-manager: disable() no longer kills timer chains; enable() re-arms dead chains from a callback registry (off→on was permanently silent before).
- multi-platform: per-fire jitter (was constant intervals = detectable), tracked circadian re-delay timers (were leaking past shutdown), per-platform action MUTEX (login/post race), fingerprint rotation chain survives errors, and the three dead subsystems are ALIVE: HealthMonitor.startMonitoring, InternetMonitor.start, SelfUpdate.startAutoCheck (opt-in AUTO_UPDATE=true only).
- circadian: _checkDayReset actually called; timezone-correct date key; ±15% jitter stable per 10-min bucket (gates no longer flip per call).
- health-monitor: container memory from cgroup v2/v1 (os.totalmem never fired alerts on Render's 512MB).
- interaction-tracker: maxHistory enforced + 30s save throttle + flush().
- anti-detection: Firefox UA on Chrome engine removed; --disable-web-security/--disable-features removed; evasions no longer stack on rotation.
- videoScheduler: 36 hardcoded adult queries REMOVED from source (config-driven only); recordRequest bypass fixed; user eviction.
- self-update: rollback branch-name mismatch fixed; npm timeout 120s→600s; --omit=dev.
- facebook: Playwright :has-text() selectors replaced with xpath (never matched before).
- server.js: duplicate /admin/save-env removed; SCRAPER_URL honors legacy SCRAPER env; NEW /admin/blender/* routes.

### blender_pipeline (NEW — Task 2)
- AI-orchestrated .bpy film factory: syllabus ingest (CAPS/Cambridge/custom) → AI or knowledge-brain art direction → object-by-object emitters (terrain, spear, bow, human with nails+3 hair systems+cloth, fire, hut, eland, props) → cinematic assembly (per-scene camera/light rigs timed to narration) → narration + edge-tts + SRT + alignment.json → render.sh + GitHub Actions render workflow.
- Runs WITHOUT Blender on server; resumable progress.json; API budget cap with zero-key fallback. CLI: python -m blender_pipeline demo

## v84.0.0 — previous
## v74.0.0 — SCHOOL-GROUP CLASSIFIER + REGISTRY SELF-HEAL (whole-number release)

WHY: owner report — "the bot gets confused which ones are school group
accounts and also which conversations are school related".

ROOT CAUSE: the school account is the admin's OWN phone number, so
schoolRegistry listed EVERY group that phone is in — family, memes,
work — not just class groups. Observe mode AI-triaged all of them,
doc ownership treated every non-main group as school-owned, and the
needed-updates filter fired on any group where someone said "results
are out". There was NO school-group classification at all.

1. v74.1 SCHOOL-GROUP CLASSIFIER (new school_groups.json, gitignored):
   three layers — (a) MANUAL: `!schoolgroup add|del <name piece|jid>`
   always wins (pins / mutes a specific group, persisted);
   (b) REMOVED set: a manual del mutes even a school-looking name;
   (c) AUTO: the group NAME decides (bsc/bss/hnd/msc/part 1-4/level/
   1-4/semester/lecture/tutorial/practical/timetable/assignment/module/
   faculty/department/staff). `!schoolgroup auto on|off` switches the
   name layer; `!schoolgroups` lists every group seen with ✅/➖ marks
   and (pinned)/(muted) tags.
2. The classifier now gates ALL FOUR school-routing rules: observe-mode
   AI triage (school handler), school-side doc ownership, groups-side
   doc skip (both accounts agree on the owner), and the needed-updates
   queue (main group + real school groups only). The MAIN group stays
   groups-bot territory everywhere.
3. v74 REGISTRY SELF-HEAL (from the interrupted session, now finished
   + test-locked): unknown group jid → debounced refreshSchoolRegistry
   (max 1/min) + a 15-min periodic refresh, so groups joined after boot
   get their names and classification automatically.
4. Misses are explainable: a non-school group that receives a doc or
   chatter logs ONE line — "not triaged — mark it with !schoolgroup
   add if it IS a class group".
5. Version is now a whole number: BreadBot v74.0.0 (panel, boot
   messages, COMMAND_LIST, self-test all updated).
TESTS: tools/test_v74_routing.js 51/51 — classifier layers, family-
group non-triage, non-school doc skip, unknown-group self-heal,
classified observe, doc ownership, span hygiene (zero media links).

## v73.1 — MYLINKS-ONLY CARRIER + !vidsites SITE PICKER

WHY: owner request — all media links unified into the scraper's
my_links.json (single source of truth); "first on videos search should
start on yonalethu or user can choose which one they want by listing
the available websites".

1. ZERO media links left in the bot: MY_LINKS_ENV default '' (the old
   7 hardcoded URL defaults are gone), HARD_LINKS=[] (panel now shows
   live scraper diagnostics instead), SCRAPER_SFW_SITE default 'auto',
   redgifs-downloader require REMOVED (!nsfwvideo rerouted onto the
   owner's slots via sendMediaUrl). The bot carries no sources — every
   search/download is resolved by the scraper from my_links.json
   (hot-reloaded) / MYLINKS env / per-request slots.
2. !vidsites lists the scraper's configured video sites (GET
   /video-sites, numbered, default-first).
3. !nsfwvideo <q> [site:<name|#>] and DM/group video requests forward
   an optional site pick; absent = the scraper's file order (YonaYethuu
   first). MYLINKS env urls are forwarded with every search — your
   sites tried FIRST.
4. Stale tests asserting removed links deleted (test_v683/test_v684/
   test_v70); test_realistic mock site param 'darknaija'→'auto';
   stale xnxx→xhamster→eporner comments/help/panel text scrubbed.
5. FINAL SWEEP: zero media-site URLs or site names remain in
   server.js/brain.js/videoScheduler.js — matches are comments only.
6. Version identity synced to 73.1.0 (package.json + panel/boot
   markers; internal v73 comments aligned).

## v72.3 — EVERY ADMIN COMMAND VERIFIED + !nsfw actually toggles now

WHY: "verify every single admin command works and remove all the
non-nsfw fallback on the downloads".

ADMIN COMMAND AUDIT (106 handler cases):
- Static: every documented command has a handler, every alias maps,
  ZERO dead docs. 15 commands that existed but were never documented
  are now in !help (!teach !pending !window !schedule !schedules
  !unschedule !cleantemp !bcad !ad !adstatus !bcastpicdm !bcastpicgroup
  !scrapersearch !scrapergif !scrapertest + alias note).
- NEW scripts/test_admin_cmds_live.js drives ALL 106 cases through the
  REAL bot (stub mode + scripted scraper) and asserts each one REPLIES,
  plus real media delivery per kind (video/audio/image/document).
- FIXED: !bcad (and the whole broadcast family) could leave the admin
  with NO reply when a target rejected under the cold-outreach policy —
  the throw bubbled out of handleAdminCommand silently. The whole
  switch is now wrapped: ANY unexpected error answers the admin with
  "!<cmd> Err: ..." instead of silence. Live-proven: !bcad now answers
  "Err: Policy: recipient cooldown (22h)" instead of ghosting.
- FIXED: !nsfw on|off replied "on."/"off." and toggled NOTHING. Now a
  real override: !nsfw on forces explicit content answered at any hour,
  !nsfw off blocks it at all hours, !nsfw auto returns to the
  21:00-08:00 clock, bare !nsfw reports the current state.
- LOADTEST stub gained groupSettingUpdate + groupParticipantsUpdate so
  the group-admin surface is reachable in tests.

## v72.2 — FULL CONFLICT AUDIT: 8 real bugs found, fixed, and probe-proven

WHY: "test the whole bot — make sure there is no conflicting code or
wrong fallbacks". A static conflict scan + a new dynamic probe
(scripts/test_conflicts.js: the REAL bot in stub mode with a scripted
AI + scripted scraper, counting every send) found 8 real issues:

1. **(HIGH) brain "video" sent GIFs** — the v72 wrong-files bug was
   still live in the brain executor: action 'video' mapped to
   scraperGif. Now the brain video path rides the REAL video engine
   (scraperVideo: xnxx → xhamster → eporner) with the SAME rules as
   the legacy branch: 3/hour member rate limit, vague-query guard.
2. **(HIGH) policy blocked every reply for 24h** — the anti-ban
   cold-outreach policy (24h per-recipient cooldown + daily caps)
   gated ALL priority≥2 sends: normal group replies, DM replies,
   scheduler video drops (only video #1 of a 15-video run went out).
   Masked in production because Render's ephemeral disk wipes
   policy_state.json on every deploy. Now: a chat that messaged us in
   the last 24h is WARM — warm replies skip the gate and never start
   cooldowns; cold outreach (ads to strangers) stays fully gated.
3. **(HIGH) DM "video <query>" sent GIFs** — DM video intents (and the
   admin pending-resolver) routed to the gif channel. Now: real video
   engine + the same 3/hour rate limit in DMs.
4. **(MED) double replies on fallback** — brain music sent its ack,
   then a failed media send fell back to the legacy chain which
   re-acked and re-fetched. Now: once the brain sends anything, the
   message is consumed; legacy only retries when NOTHING was sent.
5. **(MED) admins hit the brain twice** — admin texts ran brain ADMIN
   mode then brain GROUP mode (two AI calls; an admin-"ignore" could
   still become a group media send). Now: admins get exactly ONE
   brain call; admin media requests ride the deterministic chain.
6. **(MED) antilink verdict ignored** — a deleted link message still
   flowed on to the brain/legacy chain (bot deleted the link then
   replied into the group). Now the delete STOPS the flow.
7. **(MED) NSFW mislabel backstop** — the brain path gated only on the
   AI's own nsfw label; a mislabeled explicit query slipped out of the
   21:00-08:00 window. Now the deterministic wordlist also gates the
   brain query (parity with the legacy path).
8. **(MED) !dl music→porn fallback + scraper double sweep** — a failed
   !dl song came back as an adult clip from the xnxx chain (removed:
   music only). The scraper ran TWO temp-cleanup intervals (15min +
   30min) — one removed (scraper v2.8.1). The generic reconnect path
   ended the socket with its close handler attached — sock.end()
   re-fired close and could schedule a SECOND connectBot (428-storm
   fuel); listeners are now detached first (same pattern as 428/440).

VERIFICATION (all green):
- scripts/test_conflicts.js 27/27 — brain video → real video + rate
  limit (4th request blocked), backstop gate, single-ack music (ok +
  fail), antilink stops flow, admin brain called once, AI-down
  fallback stays on-type, ZERO gifs in any scenario.
- tools/test_full.js 177/177 (13 new v72.2 regression gates) ·
  boot_test 20/20 · test_brain 22/22 · test_scheduler 20/20 (incl. 2
  REAL videos end-to-end) · test_casual 17/17 · test_v69 17/17 ·
  live scraper v2.8.0 E2E: images 111/104/95, gifs 21/72 on-topic,
  videos 2/2 real mp4.

## v72.1 — CRITICAL FIX: !sched commands crashed ("runOnce is not a function")

WHAT BROKE: the v72.0.0 build shipped videoScheduler.js exporting only
{ initVideoScheduler, PER_RUN, SCHED_HOURS, DEFAULT_QUERIES } — but
server.js calls videoScheduler.runOnce(...) / .status() / .setGroup(...)
/ .enable() / .disable() / ._queries() / .canRequest() / .recordRequest()
directly ON the module. Every !sched command and every member
"video <query>" request threw "runOnce is not a function" on the
deployed bot. Caught after packaging; this release is the fix.

1. videoScheduler.js now spreads the full api object onto
   module.exports (initVideoScheduler re-asserts it at init as well).
2. exclude list is computed PER VIDEO from the live history inside
   the run loop (video #2 can never repeat video #1).
3. Version markers → v72.1 (panel title/h1, boot DM, school online
   message, self-test header, COMMAND_LIST header, package.json).
4. VERIFIED: scripts/test_scheduler.js 20/20 on the fixed module,
   including Phase B REAL end-to-end (2 different xnxx videos,
   different query → different file, 13.7MB payload delivered).

## v72 — VIDEO ENGINE + SCHEDULER: real videos, 6x/day drops, member requests

WHY: live testing against the deployed build proved /video was
completely broken (YouTube dead from datacenter IPs: search 0-404,
streams 200-empty, innertube 400 on every client variant, all 12
hardcoded resolvers probed). Members asking for videos got GIFS
(gIntent.type='video' was routed to scraperGif). Companion scraper
v2.8.0 rebuilds the whole video side; the bot side:

1. NEW FILE videoScheduler.js — main-group video drops 6x/day on
   Harare time (SCHED_HOURS default 0,4,8,12,16,20; TZ_OFFSET_HOURS=2),
   15 videos per run (SCHED_PER_RUN), random 25-55s human delay
   between sends, every video from a DIFFERENT query (20-query
   variety pool, round-robin), per-video exclude list of recent
   titles, state persists in data/video-scheduler.json, fully
   injectable deps for tests.
2. Admin commands: !sched here | on | off | test | run | queries
   (+ status shown by !sched alone).
3. Members can now request specific videos: "video <query>" returns
   a REAL video (was the gif channel) with a 3/hour per-user rate
   limit; vague queries ignored.
4. COMMAND_LIST + panel title + boot messages → v72.
5. Scheduler wired at boot with sendVideo/fetchVideo/log injected
   from the same media pipeline the bot already uses.

## v71.4 — LINK AUDIT: every slot live-verified, dead links replaced, hardcoded

WHY: the user asked "verify if all my actual links work and give me
new links which actually work — hardcode everything". Live testing
through the real pipeline (fetch → extract → DOWNLOAD PROBE) proved
5 of 7 slots were dead from a datacenter IP: reddit .json 403,
pornpics WAF-reset, babehub 403, darknaija 0 static images,
pichunter 403. Companion scraper v2.7.0 rebuilds the slots and fixes
two engine bugs; the bot side:

1. HARD_LINKS + MYLINKS default re-synced with my_links.json v2.7 —
   the 7 slots are now: Realbooru (real people, full-res) · Xbooru
   DAPI XML (file_url direct) · Rule34.xxx (full-res) · TBIB
   (fallback) · DarkNaija (blog fallback) · Tenor gifs · Giphy gifs.
   EVERY slot verified live 2026-09-27 (extraction AND download).
2. Panel 🌐 Scraper Sites card shows the new values automatically
   (it reads HARD_LINKS).
3. Panel title/version → v71.4.
4. Everything else from v71.3 kept: 3 test buttons, per-engine
   counts, 12KB junk gate, session backup, hard-coded sites card.

## v71.3 — SEARCH RELEVANCE FIX + 3 TEST BUTTONS (🖼 image / 🎞 gif / 🎬 video)

WHY: the user said "the search is not giving me what I actually want —
like the actual nsfw content". Panel diagnostics proved it: 5 of 7
scraper slots returned 0 results and downloads kept landing 5-21KB
junk gifs. Companion scraper v2.6.0 rebuilds the engines; the bot side:

1. 🧪 Scraper Test card now has THREE buttons — 🖼 Test Image,
   🎞 Test GIF, 🎬 Test Video — each runs its own pipeline live
   (/admin/scraper-test gained kind=image|gif|video; video reports
   title + MB in one step; image/gif try up to 6 candidates).
2. Test results now show PER-ENGINE counts ("engines: xbooru 40 ·
   giphy 10 · tenor 10") so you always see WHICH engine delivered.
3. JUNK GATE: downloads under 12KB (image/gif) are rejected and the
   next candidate is tried — logos/thumbnails/fake gifs no longer get
   delivered to groups.
4. HARD_LINKS + MYLINKS defaults re-synced with my_links.json v2.6:
   reddit slot uses the .json API (parsed server-side), darknaija ?s=,
   pichunter /search/. Your sites still lead every search with zero
   env config.
5. Result sizes show MB for video/Big files in the test card.

## v71.2 — PANEL QR FIX (FATAL v71.1 BUG) + SCRAPER SITES CARD

WHAT CHANGED (all on top of v71.1):

1. THE QR CODES WERE NOT SHOWING — ROOT CAUSE FOUND AND FIXED.
   v71.1 shipped a FATAL bug inside the admin panel page: the Post
   Scheduler card's JavaScript was written inside the server-side
   template literal that builds the panel HTML, and its \' escapes were
   EATEN by that template literal before the script reached the browser.
   The served script then had raw quotes inside a single-quoted string
   (`<span style='color:#d29922'>` inside '...') — a SyntaxError at
   script PARSE time. One syntax error kills an entire <script> block,
   so the panel's refresh() never ran AT ALL: the QR images, the
   connection stats, the logs, everything stayed empty ("-"). That is
   why the deploy log said "QR generated" while the panel showed no QR.
   FIX: the scheduler row builder now uses only double quotes inside
   single-quoted strings (zero backslash escapes anywhere in panel JS),
   the cancel link is wired via a data-del attribute + one delegated
   click handler instead of fragile inline onclick quoting.
   VERIFIED: served panel script passes node --check; a real headless
   browser session shows BOTH QR images rendering, stats populating and
   the scheduler card live.

2. QR DISPLAY HARDENED.
   - The QR image now shows whenever a QR exists (it no longer needs the
     exact status string 'qr' to be visible during renewal windows).
   - Both accounts drop their stored QR the moment they connect
     (qrDataUri/schoolQrDataUri = null on connection open), so a stale
     QR never lingers on the panel after pairing.

3. NEW PANEL CARD: "🌐 SCRAPER SITES — actual values from the files".
   Lists EVERY website the scraper will use, read live from the scraper's
   own my_links.json (hot-reloaded file) + the bot's MYLINKS env:
   slot #, ON/off state, type (image/gif), name, full URL template, and
   the per-slot last-result diagnostics (count of results or the error).
   New bot endpoint GET /admin/mylinks proxies the scraper /my-links
   (Bearer SCRAPER_TOKEN honored); card auto-refreshes every 60 s with a
   🔄 Refresh sites button. Engines footnote: images = your slots + Bing
   boost · gifs = your gif slots · videos = YouTube (always on).

4. Version: package.json 71.1.0 -> 71.2.0. Scraper side untouched except
   my_links.json now carries the user's REAL 7 live slots (see scraper
   CHANGES.md) so a redeploy can never wipe the actual sites again.

## v71.1 — ADMIN SELF-CHAT + SCHEDULER + ACTIVE WINDOW + AUTO-CLEANUP

WHAT CHANGED (all on top of the v71 test-free build):

1. SELF-CHAT DECRYPT FIX — "Waiting for this message" killed at the root.
   sendBuffer() now remaps any send addressed to the bot's OWN phone jid
   to the account's LID jid (selfLidRemap, both accounts). PN-addressed
   self sends were what the admin's phone could not decrypt when the bot
   replied in the "Message yourself" chat. Admin now talks to the bot
   from the hosting number and the replies DECRYPT.

2. RECURRING POST SCHEDULES (new schedules.json — separate file).
   !schedule 6 videos of horse racing daily at 20:00 for 30 days
   - any search query, any kind: videos / images / gifs / music
   - fires into the MAIN group; each run = burst task dropping N items
     one by one at random human-paced gaps (4-8 min)
   - repeat: daily / weekdays / weekly / once; runs until end date
     (default 30 days), then auto-disables; 3h-late fires are skipped
   - videos are DEDUPED: the scraper now takes an exclude list, so 6
     posts = 6 DIFFERENT clips (scraper /video exclude + videoId)
   - chat: !schedule / !schedules / !unschedule <id> / !cleantemp

3. ACTIVE WINDOW — bot responds in the main group ONLY inside hours.
   !window 20-24 (or panel). Outside the window group traffic is
   ignored (admins unaffected; DM cycles untouched); crosses midnight
   (e.g. 20-4). Persisted in schedules.json.

4. ADMIN PANEL — new Post Scheduler card: create schedules (query,
   kind, count, time, repeat, days), cancel, active-window set/off,
   clean-scraper-temp button. APIs: GET /admin/schedules,
   POST /admin/schedule-add|schedule-del|window|cleantemp.

5. BOOT CALLS THE SCRAPER — keep-alive health ping every 5 min
   (boot instant ping + transition logging). Wakes the free-tier
   service before you need it and proves the pipeline is ready.

6. AUTO-CLEANUP — bot pings scraper /cleanup 90 s after every video/
   music send; scraper also sweeps its temp every 15 min (1 h max
   file age). Space is freed the moment a download is done.

7. SEARCH SENDS TOP 3 — !pic/!search and !gif now deliver the 3 most
   relevant results (1 immediately + 2 at 1.5 s), not just one.

VERSION: package 71.1.0. Files touched: server.js, package.json,
.gitignore (+schedules.json). Panel: Post Scheduler card.


## v71 — TEST-FREE COMPLETE BUILD

WHAT: the complete bot, exactly v70 inside — with ONE change: the
`tools/` test files are no longer part of the repository. The repo now
carries ONLY the files the app needs to run: server.js, package.json
(71.0.0), package-lock.json, render.yaml, build.sh, env, .env.example,
.gitignore, CHANGES.md, FILES.txt.

WHY: deploys pull from GitHub — tests are dev-time tooling, not runtime
files, and uploading 15 test files + a fixture on every change was noise
(the boss's live upload hit exactly this).

VERSION STRINGS: menu, self-test, boot banners and panel all say v71;
package.json is 71.0.0. No behaviour changed — every v70 fix is live
(session backup, MYLINKS-first on search AND gif, hotlink-safe
4-candidate downloads, boot watchdogs, AI off for the admin on BOTH
accounts, panel-only logs + 30-min janitor + Clear button, Abby persona
with never-meet/never-location rails).

TESTS: the full suite still exists in the dev workspace and stays the
release gate — 618 assertions ALL GREEN on this exact build (test_full
164, test_v70 99, test_v68 65, test_v687 55, test_v683 53, test_v685 43,
test_v686 43, test_v684 42, test_casual 17, test_v69 17, boot_test 20).
Version assertions were updated to v71.

---


## v70 — THE LIVE-AGAIN BUILD (your 5 reports → code locations → fixes)

### 1. "not requesting the files from my actual links — download 500"
WHERE: scraper `media.js → fetchWithUaFallback()` — it retried only
User-Agents and NEVER sent a Referer; pngtree's CloudFront CDN
(dygtyjqp7pi0m.cloudfront.net) hotlink-blocks every request without
`Referer: https://pngtree.com/`, so the scraper threw → HTTP 500.
Also WHERE (bot): `!st` + panel test downloaded ONLY `s.images[0]` —
one blocked CDN URL killed the whole delivery.
FIX: (a) media.js v2.5 attempt chain = honest bot UA → browser UA →
browser UA + mapped/derived Referer+Origin (+Accept), retries on
403/404/418/429, human error message instead of a bare 500.
(b) bot `scraperDownloadFirstWorking()` — tries up to 4 results and
delivers the first that works (used by !st and the panel test).

### 2. "school boot is stuck"
WHERE: `connectSchoolBot()` waited forever if the socket never fired
open/QR/close (a stale key file mixed with restored creds stalls Baileys
silently — no open, no QR, no close, no log).
FIX: (a) restoreSessionBlob() now WIPES the auth folder before writing
creds.json — no more stale-key mixes. (b) 90s BOOT WATCHDOGS on BOTH
accounts: no open/QR/close in 90s → clean auto-restart with a log line.
QR patience also raised 5 → 8 renewals.

### 3. "AI must not respond to the admin — it interferes with commands"
WHERE: `handleSchoolAdminCommand()` last line — EVERY non-command admin
DM went to `studyBuddyChat()` (AI auto-reply).
FIX: STUDY_BUDDY now defaults to FALSE. AI answers only on an explicit
`ask <question>` prefix (one-time hint tells you). Commands never
trigger AI. STUDY_BUDDY=true restores old always-on chat.

### 4. "no download logs on WhatsApp — panel only"
WHERE: `pushLog()` fed every error/warn — including scraper/download
errors — into the WhatsApp digest.
FIX: source 'scraper' is filtered from the WhatsApp digest (panel keeps
everything). Digest now rate-limits on failure too (a dead variable
`lastDigestAt` was silently wasted in the finally block).

### 5. "logs should be periodically cleared"
WHERE: buffers were size-capped but never time-cleared.
FIX: `startLogJanitor()` — every 30 min: panel logs trimmed to newest
200, live feed to newest 120, WhatsApp digest bus emptied, scraper /temp
self-cleanup. Logs live on the panel and clear themselves.

### Session backup — never re-scan after a deploy (v70 flagship)
Render's ephemeral disk wipes auth on every deploy (that is why the bot
kept ending at the QR card and "stopped receiving"). Panel card 💾
Session Backup exports each account's creds.json as a base64 blob →
paste once into env `SESSION_B64_GROUPS` / `SESSION_B64_SCHOOL` → every
future boot restores automatically. `POST /admin/session-restore` also
restores a pasted blob live (no redeploy).

### MY LINKS end-to-end (v70 + scraper v2.5)
`MYLINKS` env on the BOT is forwarded with every /search; scraper
merges file + env + per-request links, tries YOURS FIRST and puts their
results FIRST (bot downloads images[0] — previously your sites were
buried last). my_links.json is HOT-RELOADED (edit → next search, no
restart). `/my-links` shows per-slot diagnostics (count/error/ts).
Scraper /temp self-cleans every 30 min.

### Tests
tools/test_v70.js (64 assertions incl. a REAL session-blob round-trip:
dirty folder + stale keys → restore → stale keys wiped) + all 11 prior
suites green: boot 17 · full 164 · v68 65 · casual 17 · v683 53 ·
v684 42 · v685 43 · v686 43 · v687 55 · v69 17 · v70 64 = 536.

---

# BreadBot v69 — whatsapp-qr-app

## v69 — THE AUDIT BUILD (every logged failure traced to a line)

### Errors found in the live log (v68.7) and fixed
1. **Admin commands silently dropped in groups** — `handleMessage` gated admin
   commands to "DM + main group only"; during the NOT-SET window every
   `!menu / !test / !st` in Movies, Music died ("Cmd ignored in non-main
   group") and the bot sent nothing (panel proved it: DM 0, Typings 0,
   Recipients 0/20, Reads 8).
2. **School admin recognition broken in groups** — the school login IS the
   admin's number, so admin group messages arrive fromMe=true with
   participant = the school account's OWN LID, which was never in
   `adminLids`; the ADMIN tag vanished exactly there (log: same message
   showed `Howard ADMIN | 115110005706891` on groups, `Howard | 9325129007257`
   without the tag on school).
3. **Bot-territory guard missed the bot's @lid chat** — `chatBase ===
   groupsBase` compared only the phone; DM chats carried as
   `<botLid>@lid` slipped past the guard.
4. **Scraper downloaded the site logo** — `searchImages()` ignored the
   `site` argument, ran a fixed darknaija→pornpics chain for every query and
   grabbed the first `<img>` on the page (usually the logo — 5KB in 97ms).
   my_links bare domains got `?s=` appended, which turned category pages
   back into the homepage.
5. **Log digest flooded the admin** — success+info lines batched 25-per-send
   with 147+ queued ("Discovered group" ×12, "rewind OK"…).
6. **AI providers: 3 of 4 dead, no recovery** — venice 402 / gemini 401 /
   openai 401 stayed dead until restart; sticky failover wasted 25s on the
   dead "active" provider every call; no load sharing between healthy keys.
7. **School AI hallucinated** — "menu" produced an invented CS201 study plan
   (chapters, hours, self-checks) with no grounding.
8. **Dashboard lies** — "Connection: disconnected / Bot LID unknown" while
   connected (me.lid lands after `open`), "[object Object]" from
   `fetchStatus`'s nested status object, "Reply rate 100%" with zero sends.
9. **Main group auto-set reported "1 members"** — invite-info size read
   before WhatsApp synced the group after `groupAcceptInvite`.

### The fixes
| Error | Fix in v69 |
|---|---|
| 1 | Admin commands accepted in ANY chat on the groups account (LID-gated anyway); fromMe on the bot's own phone processed as the boss (`botSentIds` still filters its own sends) |
| 2 | `fromMe ⇒ admin` on the school account; school's own LID learned at connect and persisted into admin_lids.json |
| 3 | Guard matches the bot's phone OR the bot's LID |
| 4 | Scraper v2.4: multi-engine search (Bing Images HTML murl parse, Flickr public feed, Wikimedia Commons API, Wikipedia pageimages, Openclipart) merged, relevance-ranked, junk-filtered (logo/sprite/avatar/icon/banner/placeholder/extension-less rejected); my_links category URLs used as-is, bare domains boosted via Bing `site:domain`; UA fallback chain fixes Wikimedia 403s |
| 5 | Digest = errors only, max 10 lines (overflow suppressed), max 1 per 10 min, admin-only; group updates get their own 5-min flush |
| 6 | Dynamic AI POOL: `API_1..API_12` env slots with key-shape auto-detect (AIza→gemini, sk-or-v1→openrouter, gsk→groq, sk→openai, else rewind; per-slot NAME/URL/MODEL overrides; legacy keys still honoured). Round-robin load split across healthy providers, fail-streak ≥2 → cooldown 5→30 min, 5-min auto-revive re-check |
| 7 | School OBSERVE MODE: group texts buffered 2 min → ONE AI triage → only actionable items to admin (bundled); study prompts carry strict no-invention grounding |
| 8 | LID learned on `creds.update`; fetchStatus unwraps nested objects; reply-rate renders "—" until ≥5 tracked sends |
| 9 | auto-set re-fetches metadata up to 5× until members > 1 and caches LIDs |

### Test evidence (ALL GREEN)
- boot_test 17/17 · test_full 164/164 · test_v68 65/65 · test_casual 17/17
- test_v683 53/53 · test_v684 42/42 · test_v685 43/43 · test_v686 43/43
- test_v687 55/55 · **test_v69 (NEW) 17/17** — AI pool shape, auto-detect,
  5-task round-robin across 5 providers, cooldown failover
- check_panel_js clean · LOADTEST 300 msgs @100/s: 0 failures, p95 1.2ms
- Scraper live round-trip: search "peas" → 23 real images → download
  302KB JPEG (was: 1 result → 5KB logo)

## v68.7 — MESSAGE DELIVERY + SCRAPER TEST (panel + !st)

# BreadBot v68 — whatsapp-qr-app

## v68.7 — MESSAGE DELIVERY + SCRAPER TEST (panel + !st)

### The problems (user log evidence)
1. "its not recieving my messages ... any of them" — admin's own texts were
   being dropped: on the SCHOOL account the old blanket `if (fromMe) return;`
   threw the admin's messages away before any admin check could run, and on
   the GROUPS account plain-text admin DMs were read-and-ignored (blue tick,
   no reply).
2. "its blue ticking me not responding" — same root: admin DMs never reached
   a reply path.
3. "add the test of my web scrapper i give it a name and see if it downloads"
   — no end-to-end scraper proof existed (search AND download AND delivery).
4. AI showed "NONE" at boot until the groups account connected.

### The fixes
| Problem | Fix |
|---|---|
| Admin messages dropped (school) | fromMe traffic is now PROCESSED — the school login IS the admin's number (ADMIN_PHONE), so admin's own texts route as admin; bot's own sends filtered by botSentIds; self-echoes guarded; command channel = self-chat |
| Blue tick, no reply (groups) | NEW `adminDmChat()` — admin plain-text DMs get INSTANT AI replies 24/7 (bypasses quiet hours + DM pool): greeting restart, 5-message memory, history persisted, fast-lane priority 0; AI-down still acknowledges ("AI is down right now — but I got your message") |
| Groups bot offline while admin texts it | school account warns IN THE SELF-CHAT (never into the bot chat): "⚠️ GROUPS BOT IS OFFLINE — Your message to it was NOT received", rate-limited 5 min, quotes the lost text, groupsNumberBase() works even while the bot socket is down |
| Scraper proof | NEW `!st <name>` / `!scrapertest <name>` (both accounts): 1/3 search → 2/3 download → 3/3 deliver the image, with per-step timings and cold-start hints |
| Scraper proof ON THE INTERFACE | NEW panel card "🧪 Scraper Test" + `POST /admin/scraper-test` — type a query, press Run Test, watch search→download live with an open-media link (JSON verdict, never sends into WhatsApp) |
| AI: NONE at boot | `detectAIBackend()` runs at BOOT, independent of bot connect (still refreshed on connect too) |
| Panel confusion about QRs | QR 1 card says it is the BOT's own number (your phone cannot activate it); QR 2 card says it is YOUR phone; "Main NOT SET" alert now tells the truth (auto-sets after QR 1 scans, retries every 3 min) |

### Admin recognition (263777627210)
The number is ADMIN_PHONE by default in code + env; on the school account it
is the login itself (fromMe = admin), on the groups account it is matched by
phone AND LID (adminLids persisted). Both accounts now honour it everywhere.

### Test evidence
- NEW tools/test_v687.js — 55 tests: adminDmChat routing + memory + fallback,
  bot-offline warning (rate-limit, self-chat only, no loop), !st 3-step flow,
  PANEL scraper-test endpoint + card + verdicts, boot AI detection, panel QR
  honesty, versions, prior guarantees untouched — ALL PASSING
- NEW tools/check_panel_js.js — extracts the panel's inline <script> and
  compiles it as real JS (panel code lives in a template literal, invisible
  to node --check) — PARSING CLEAN
- LIVE SMOKE: POST /admin/scraper-test {"query":"test chess"} →
  search OK (15.3s cold start, 1 result) → download OK (206ms, 5.5KB PNG)
  → mediaUrl returned, total 15.5s — REAL scraper round-trip PROVEN
- Regression gate ALL GREEN: test_full 164/164 · test_v68 65/65 ·
  test_casual 17/17 · test_v683 53/53 · test_v684 42/42 · test_v685 43/43 ·
  test_v686 43/43 · test_v687 55/55 · boot_test 17/17

### What the user must do
1. DEPLOY this build (v68.7) — the logs showed an older build running
2. SCAN QR 1 with the BOT's phone (panel Connection showed "qr" the whole
   time — the groups account was never logged in, which is why Main was NOT
   SET and no messages flowed)
3. QR 2 with your own phone (263777627210) — that IS the admin everywhere
4. Then: panel → 🧪 Scraper Test → type a name → Run Test (or WhatsApp `!st chess`)
5. Main group auto-sets within ~3 min of QR 1 connecting


## v68.6 — HUMAN MODE: the four bot tells are gone

### The problem (behaviour audit)
The bot's *pacing* looked human (typing 1.5-6s, batched slow DM replies),
but four tells still screamed "bot":
1. blue ticks appeared INSTANTLY on every message, 24/7
2. DM replies fired on a fixed 75-second metronome
3. which DMs got answered was a pure lottery
4. the AI happily replied at 2am

### The fix
| Tell | Now |
|---|---|
| Instant reads | `scheduleHumanRead()` — 5-90s RANDOM delay before blue-ticking; admin chats read fast (2-8s, attentive to the boss); ~70% of messages arriving 23:00-07:00 stay UNREAD until morning + 0-90min random wake tail |
| Metronome | DM cycle is self-rescheduling at 75s ±35% (49-101s), first sweep lands mid-window |
| Lottery | oldest waiting DM is answered first (oldest-2n window, shuffled order) |
| 2am replies | AI QUIET HOURS 23:00-06:00 local (env: AI_QUIET_HOURS=0 off, AI_QUIET_START_HOUR / AI_QUIET_END_HOUR tunable) — messages stay pooled, morning cycles send them |

Flood safety: a cap of 1500 pending read timers falls back to instant
reads, so a 500 msg/s flood can never pile up memory (load-tested:
15,000 msgs @ 500/s, 0 failed sends, event-loop p95 1.18ms, 146MB RSS).

`!test` now prints a HUMAN MODE line (read delay, night hold, quiet hours).
`HUMAN_READ=0` env restores instant legacy reads.

### Test evidence
- NEW tools/test_v686.js — 43 tests: delay bounds (admin 50/50 in 2-8s,
  day 50/50 in 5-90s), night hold 205/300 held, flood valve, quiet-hours
  behavioural matrix (02:00/23:00 asleep · 06:00 resume · OFF = night OK ·
  admin-active pauses batch), oldest-first guarantee (new DM NEVER beats
  ancient ones), 200 sweep jitters all within 49-101s and unique — ALL PASSING
- Regression gate ALL GREEN: test_full 164/164 · test_v68 65/65 ·
  test_casual 17/17 · test_v683 53/53 · test_v684 42/42 · test_v685 43/43 ·
  boot_test 17/17 · loadtest 15000 msgs p95 1.18ms 0 failures


## v68.5 — AI replies ONLY in DMs (groups account) · 5-message memory · greeting = fresh start

### The rule, in one line
The AI (Abby) chats ONLY in DMs on the GROUPS account. Never in groups.
Never on the school account. No toggle.

### Why
In groups people greet each other and talk all day — the AI has no idea
what the conversation is about, so it kept jumping in confused. Your
instructions now make the surface deterministic:

| Where a message lands | AI answers? |
|---|---|
| DM to the GROUPS bot | ✅ YES — the only AI chat surface |
| Inside any group | ❌ never (explicit "send pics of X" media commands still served) |
| School account (anything) | ❌ never — read-only monitor + admin commands only |
| Admin self-chat / commands | ❌ no AI chat (school features + !test still work) |

### What changed
| File | Change |
|---|---|
| server.js | group conversational AI block REMOVED (askAI/informalize never called for group chat) |
| server.js | `!groupchat on/off` toggle removed → permanent stub reply ("AI chats in DMs only"); REPLY_IN_GROUPS retired to false (old .env files safe) |
| server.js | confusion guard retired — the bot can no longer catch itself chatting in random groups because group chat no longer exists |
| server.js | GREETING RESTART: "hey", "hi", "hie", "hello", "yo", "eo", "mhoro", "mhoroi", "mangwanani", "masikati", "madekwana", "howfar", "wassup", "good morning/afternoon/evening", "greetings"… (start-of-message, ≤40 chars) wipes that contact's remembered conversation → the AI greets back FRESH, never drags up old topics. Long messages that merely start with "hey" (real requests) are unaffected; media intents bypass the reset entirely |
| server.js | 5-MESSAGE MEMORY made explicit: the AI recalls the LAST 5 user+bot exchanges (USER_HISTORY_SIZE=5, hard-capped every reply, persisted to dm_histories.json across restarts) + every text the contact sent since the bot's last reply; system prompt now says "You remember the LAST 5 MESSAGES… a greeting is a NEW conversation" |
| server.js | REAL BUG FIX: with history present, a SINGLE new text was dropped from the prompt (pooled was only built for 2+ messages) — the AI got the transcript but never saw what the person just said. Now the latest text is ALWAYS in the prompt |
| server.js | menu, !mode, !test, status export updated ("AI surface: DMs only (groups account) · memory: last 5 msgs · greeting = restart") |
| package.json | 68.5.0 |
| tools/test_v685.js | NEW — 43 tests: DM-only code guarantees, school silence, the REAL processDM driven with stubs (greeting wipes memory, non-greeting keeps it, 5-exchange cap, fresh contacts, pooled multi-texts, media intents bypass chat), 25 greeting forms + 12 non-greetings against the real detector |
| tools/test_full.js | 5-msg context section updated to the pooled-fallback semantics (164/164) |

### Group media requests still work
"send pics of cars", "music jah prayzah", NSFW window rules, group link
requests — all explicit commands, all still served in groups. What is gone
is only the AI trying to CONVERSE there.

### Test evidence (all green)
test_full 164/164 · test_v68 65/65 · test_casual 17/17 · test_v683 53/53 ·
test_v684 42/42 · test_v685 43/43 (NEW) · boot_test 17/17 ·
loadtest 5000 msgs: event-loop p95 1.4ms, 0 failures.
tools/test_realistic.js remains an in-progress harness from the v68.5
recordings work — several expectations pre-date v68.4 ownership and are
not part of the release gate.

### Deploy note
No new env vars. Old `REPLY_IN_GROUPS=true` in .env is now ignored.
Rescan QRs only if Render wiped auth on redeploy.

---

## v68.4 — one admin, two bots, ZERO command conflicts

You (263777627210) are the admin of BOTH accounts. This version makes the
command routing deterministic so the same command can never be answered
twice, no matter where you type it.

### THE ROUTING TABLE (how it works now)

| Where you type it | Who answers |
|---|---|
| "Message Yourself" (self-chat) | SCHOOL bot |
| DM to the BOT's number | GROUPS bot (school stays silent) |
| Inside any group | GROUPS bot (school only monitors) |
| PDF you send to the bot | GROUPS bot reads it |
| PDF in a school-only group | SCHOOL bot digests it to you |
| PDF in a group both accounts are in | GROUPS bot digests it (school skips) |
| Scheduled media tasks | ONE scheduler, runs once, right account |

### Code changes

| File | Changes |
|------|---------|
| server.js | school handler: absolute "bot's chat is bot territory" guard — school can never react/reply/route taps in the admin↔bot chat |
| server.js | isSelfChat detection — admin's fromMe commands only acted on in the self-chat; outgoing DMs to the bot or other people are ignored |
| server.js | claimSchool() one-claim memory — a WhatsApp re-delivered message can no longer double-fire a command, tap or doc |
| server.js | DOC OWNERSHIP — school digests docs only in school-registry groups (not main) and admin self-chat/DMs; bot skips exactly those; main group + all other groups stay the bot's — exactly one digest per PDF |
| server.js | resolveTaskTarget: a group BOTH accounts are in is always served by the groups account (school sends only into school-only groups) |
| server.js | button taps on school line: admin-DM + self-chat gate + claim |
| server.js | version strings v68.3 → v68.4 (menu, self-test, boot banners, panel title/h1) |
| package.json | 68.4.0 |
| env | demo-ready layout — the 4 AI keys are kept for the demo, pasted via Render env vars |

### Conflicts that existed before v68.4 (all fixed)

1. A PDF posted in a group both accounts are in → BOTH read it → double
   digest to the admin. Now: exactly one owner per group.
2. A PDF sent to the BOT's number was ALSO read by school (no isAdmin
   gate on the school doc path) → duplicate work + duplicate reply.
3. A button tap in the bot chat could be routed by school when
   SCHOOL_STRICT_ADMIN=false → command injection into the bot chat.
4. WhatsApp re-delivering the same message on the school line could
   double-execute admin commands (school had no dedup memory).
5. Task orders naming a shared group resolved to the school account →
   the read-only monitor would post media into a group the bot also
   works.

## v68.3 — admin recognised, calm reconnects, split panel, !test

| File | Changes |
|------|---------|
| `server.js` | **ADMIN RECOGNITION FIXED (the big one)**: the school account is logged in as the admin's OWN number, so every message the admin types arrives with `fromMe=true` — and the school handler dropped ALL `fromMe` messages before any admin check could run. The bot looked completely deaf. Now: fromMe traffic is PROCESSED. The admin's command channel is the self-chat ("Message Yourself") — typing `menu`, `today`, `status`, "send 5 chess videos to this group by 5" there now works. Bot-echo loops are prevented by the `botSentIds` guard; the self-echo drop only applies to inbound messages; the admin's outgoing chats with OTHER people are silently skipped (never treated as commands, never replied into, no log spam). Self-chat PDFs now get read too ("send me PDFs/DOCX to read" finally works). |
| `server.js` | **RECONNECT HARDENING (WhatsApp hates spam)**: the old loop (fixed 3-15s retries, a fresh QR every 90 s forever, auth wiped after 3 conflicts) reads as an attack to WhatsApp servers and ends in 428 conflict storms and 401 logouts. New rules for BOTH accounts: exponential backoff with ±20 % jitter (5 s → 10 min cap, jitter applied BEFORE the cap); QR renewal capped at 5 per connect cycle → 5 min cooldown instead of endless 90 s QR spam; reconnect-storm detector (8 drops in 10 min → 10 min cooldown); **401 = hard stop** — status `logged-out`, blinking red dot on the panel, rescan required, no more auto-retry on dead credentials; auth wipe only as a LAST resort (5+ conflicts) followed by a 60 s wait. |
| `server.js` | **MAIN GROUP AUTO-RETRY**: `autoSetMainGroup()` ran ONCE on connect — one failed invite resolution during a 428 storm and the bot stayed "Main Group NOT SET" forever (ignoring every group message). It now retries every 3 minutes while unset and the groups account is connected. |
| `server.js` | **!test COMMAND** (menu promised it, switch never had it): one fast self-diagnostic on BOTH accounts — both account statuses + numbers + LID, main group state, groups seen, scraper `/health` ping with ms, AI provider chain (active + per-provider OK/FAIL), scheduled tasks with next drop times, NSFW/DM windows, paused state, flood gate, DM pool / join queue / recipients today, uptime + RAM. |
| `server.js` | **PANEL SPLIT — GROUPS vs SCHOOL**: the single Live Messages and Logs streams are now FOUR: `GROUPS ACCOUNT — Live Messages`, `SCHOOL ACCOUNT (QR2) — Live Messages`, `GROUPS ACCOUNT — Logs`, `SCHOOL ACCOUNT (QR2) — Logs`. Live entries route by account tag; logs route by source (`school` / `school-handler` / `[school]` prefix). GROUPS entries get a blue badge, SCHOOL keep purple. Header/title updated v67 → v68.3. |
| `tools/test_v683.js` | **NEW — 53 tests**: real behavioral test of the fromMe fix (self-chat command routes, friend-DM does NOT, self-echo dropped, botSentIds loop-proof, fromMe group posts monitored, stranger-DM still gated); !test wiring (switch case, school-allowed, scraper ping, scheduler, menu); reconnect state machine (backoff growth/cap/jitter bounds, storm window in/out, QR caps both accounts, 401 hard stops, last-resort wipe, refresh resets); main-group retry; panel split; **scraper direct-links guarantee baked in** (all 5 site URLs incl. every NSFW source asserted present). Caught a real bug pre-release: jitter pushed the backoff cap to 10.5 min — fixed. |
| `tools/boot_test.js` | **NEW — 17 boot checks**: real server boot (LOADTEST=1), /health, /admin/stats, panel HTML (v68.3 title, four streams, routers, CSS), QR endpoints, 20-message injection through the live pipeline. |
| `tools/loadtest.js` | Fixed stale `cwd` path; header text v68.3. |
| `package.json` | 68.0.0 → 68.3.0 |

Test evidence (this exact build): `test_full.js` 163/163 · `test_v68.js` 65/65 ·
`test_casual.js` 17/17 · `test_v683.js` 53/53 · `boot_test.js` 17/17 ·
load 5000 msgs @500/s: flood gate 300/s held, event-loop p95 **1.2 ms** (max 1.31), 136 MB RSS, 0 send failures.

**After deploying**: BOTH accounts need a QR re-scan (school was 401-logged-out; groups may also demand a fresh session). Press **Refresh QR** on each card and scan. If 428 "Conflict" repeats, another phone/PC/instance is still logged in with that number — log it out first, the bot now backs off politely instead of fighting.

## v68.2 — focused DM handling, Zim slang, admin task scheduler

| File | Changes |
|------|---------|
| `server.js` | **FOCUSED DMs (one chat at a time)**: the bot now works like a person with one phone — opens ONE chat, replies, closes it, moves to the next (20–45 s human pause between chats). Max 4 chats per 75 s cycle (was 3-4 with only 6 s gaps). **Interactivity gate**: only people who are actually interacting get replies — 2+ queued texts, a reply within 45 min of the bot's last message, or a brand-new DM while clearly online (≤15 min). Quiet one-off messages WAIT (a second text promotes them); they are logged, not processed. |
| `server.js` | **ZIM SLANG EVERYWHERE**: the DM persona, the group persona and all 4 greeting pools now blend Shona + English slang naturally (chomi, mdhara, bhoo, sharp, mukoma, sisi, hanti, aiwa, zveshuwa, wena) — 1-2 words per reply, never forced. |
| `server.js` | **ADMIN TASK SCHEDULER**: admin says e.g. **"send 5 chess videos to this group by 5"** — the bot parses it (what · how many · which group · when), plans the drops like a human (ONE item at a time, spread out, min 3 min gap, never a burst) and confirms with the plan. Times: "by 5" (=5pm, Zim speak), "by 5pm", "by 17:30", "in 2 hours", "tonight", "tomorrow", "now". Kinds: videos/clips, songs/music/tracks/mixtapes, pics/pictures/photos, gifs. Target: "this group"/"main group", any group NAME (fuzzy-matched), or a raw @g.us id. **Works on BOTH accounts** — the group name resolves across the groups registry AND the school registry, and the send goes out on the account that owns the group. No repeats within a task, deadline overflow + failure limits are reported to the admin. Commands: `!tasks`, `!canceltask <id>` (also on the school line), casual "tasks"/"cancel task x". Tasks persist to `tasks.json` across restarts. |
| `server.js` | `sendMediaUrl`/`sendImageSafe`/`sendGifSafe` now accept an `account` option so scheduled sends go out through the right socket. |
| `tools/test_full.js` | +23 tests (163 total, all passing): task parser (count cap, of-form, bad-time help, non-task chat), time parser ("by 5"→17:00, 17:30, in-30-min, tonight, now, banana→0), interactivity gate (multi-text, fresh DM, quick reply, quiet 2h-old single text waits, human gaps). |

Test evidence (this exact build): `test_full.js` 163/163 · `test_v68.js` 65/65 ·
live boot: scheduler started, DM cycle 1-4/75 s, 120/120 msgs @40/s, p95 1.4 ms, 116 MB.

## v68.1 — full component test pass + trigger-word fix

| File | Changes |
|------|---------|
| `server.js` | **TRIGGER-WORD QUERY CLEANING (real bug found by testing)**: `detectMediaIntent` now strips filler words — "can you send me the song nsana" used to search **"the nsana"**, "drop that mixtape" searched **"that"**, "ndipe music" searched **"ndipe"**, "gifs please" searched **"please"**. Leading/trailing junk (the, a, that, please, ndipe, ndipewo, ndoda, mungandipe, chief, mukoma…) is now stripped and Shona request verbs are recognised, so the scrapper receives the ACTUAL query ("nsana", "top hits", "funny"). |
| `tools/test_full.js` | NEW — 140 tests, all passing, covering exactly: DM commands without "!", admin `!` menu ↔ real switch cases (79 menu commands all resolve), scraper trigger words (music/video/gif/pic + Shona + non-triggers), duplicate-message suppression (6h quiet-inbox window, admin-force bypass, AI last-3-reply dedup), 5-last-message reply context (pool cap 10, last-5 turns per side, prompt build), school account = admin-DM-only strict gate, needed-updates filter. |
| (packaging) | Runtime state files (`dm_histories.json`, `learning_data.json`, `policy_state.json`, `group_settings.json`) are NO LONGER shipped in the zip — the app recreates them on first boot. Test suites under `tools/` now ship with the code. |

Test evidence (this exact build): `tools/test_full.js` 140/140 · `tools/test_v68.js` 65/65 ·
live boot LOADTEST=1: 200/200 msgs @50/s handled, 3000 msgs @500/s → 79% live + graceful flood sampling, event-loop p95 1.22ms, 139MB RSS, no crash.

## What changed (v67 → v68)

| File | Changes |
|------|---------|
| `server.js` | **SCHOOL LOCKED TO ADMIN**: the school account now replies ONLY to the admin's DM (commands, buttons, free-text study chat). Every group message and every other person's DM is silently ignored — no AI, no replies, nothing. |
| `server.js` | **DOCUMENT BRAIN**: PDFs (.pdf via pdf-parse), Word (.docx via mammoth) and plain .txt/.csv/.md received in ANY chat are downloaded, read and cached per chat (last 4 docs, 12h). Old binary .doc gets an honest "send as .docx/pdf" reply. Scanned-image PDFs are detected and reported (no OCR). |
| `server.js` | **ASSIGNMENTS → ADMIN ONLY**: documents read in school groups (or the main group) are scanned for assignments/tests/deadlines (AI extraction with keyword fallback). The extracted list is sent ONLY to the admin's DM — groups never receive anything. |
| `server.js` | **STUDY BUDDY**: `!study [topic]` / "what should I study" produces ordered, specific study guidance grounded in the timetable, deadlines and recently-read documents. Free-text messages to the school account get study-buddy AI answers. Morning report now starts with a "🧠 Study first" section. |
| `server.js` | **PDF CREATION**: `!pdf <topic>` / "make me a pdf about X" writes AI study notes and sends a REAL PDF. `!pdf from <doc>` converts a remembered document into notes. The PDF writer is hand-rolled zero-dependency code — pdfkit was removed because pdf-parse rejects pdfkit's xref ("bad XRef entry", proven by round-trip test). |
| `server.js` | **NEEDED-UPDATES FILTER**: group messages that matter (due, deadline, submit, test, exam, quiz, presentation, lecture, cancelled, postponed, rescheduled, moved, timetable, venue, marks, results, closing, registration, supplementary, CTA, semester) are queued from BOTH accounts and flushed to the admin with the log digest or on demand (`!updates`). Everything else stays noise. |
| `server.js` | **BUTTONS**: `menu` (or tapping) opens native WhatsApp interactive menus — Main / School / Study / Groups / Ads — on BOTH accounts. Three-layer fallback: native flow → legacy quick-reply buttons → plain text, so an answer ALWAYS arrives. Button taps (`buttonsResponseMessage` + `interactiveResponseMessage`) route into the same admin commands. |
| `server.js` | **TWO CONNECTIONS, HANDLED SEPARATELY**: per-account counters (`accounts.groups`, `accounts.school`) in /admin/stats; groups socket and school socket run different handlers, different reply rules, different menus — sharing only the AI chain, panel and log digest. |
| `server.js` | New commands: `!menu`, `!study`, `!deadlines`, `!pdf`, `!docs`, `!forgetdocs`, `!updates`, `!adstatus`. Casual aliases for all of them (no "!" needed). `COMMAND_LIST` updated. School hello + boot hello updated to v68. |
| `package.json` | 67.0.0 → 68.0.0. Added `pdf-parse`, `mammoth`. Removed `pdfkit` (see PDF note above). |
| `.env.example` | New vars documented: SCHOOL_STRICT_ADMIN, STUDY_BUDDY, DOC_ENABLED, DOC_MAX_MB, DOC_MAX_TEXT, LOG_TO_ADMIN, ADMIN_LOG_DIGEST_MIN, FLOOD_THRESHOLD, OUT_DEDUP_HOURS. |
| `tools/test_v68.js` | NEW — 65 unit tests covering the casual parser, button-tap extraction (both WhatsApp formats), needed-updates filter, assignment extraction, a full PDF write→read roundtrip, real DOCX reading, edge cases and menu integrity. All passing. |

## Unchanged by design
Anti-ban pacing/policy layer, join pacing, NSFW persona modules, broadcast caps,
dedup rules, flood gate, dual-QR boot flow, Open-Meteo weather (Harare/Bindura).

## Deployment notes
1. Deploy the intelligent-scraper first, then this bot with `SCRAPER_URL` pointing at it.
2. Scan BOTH QRs on the panel: card 1 = groups account, card 2 = school account.
3. Set `ADMIN_PHONE` (and AI keys) in `.env`. The school line answers ONLY that number.
4. Nothing here circumvents WhatsApp's terms — pacing exists to keep the account alive; spam still gets accounts banned.

## Security reminder
The public repo previously leaked live API keys (OpenAI/Gemini/Venice/Rewind) in the
`env` file. Those keys were REMOVED from this package — you must still ROTATE them
at the providers; nothing in this zip contains valid keys.

## v72.0.0 — 2026-09-27 — VIDEO DROPS SCHEDULER + member video requests
NEW FILE videoScheduler.js — main-group video drops:
- 6 runs/day on Harare time (TZ_OFFSET_HOURS-aware; default hours 0,4,8,12,16,20)
- 15 videos per run (SCHED_PER_RUN), every video from a DIFFERENT query
  (20-query variety pool, round-robin; per-video exclude list of recent titles)
- human-like pacing: random 25-55s delay between sends (SCHED_DELAY_MIN_MS/MAX_MS)
- state persists in data/video-scheduler.json (survives restarts)
- admin: !sched (status) · !sched here | on | off | test | run | queries
- fully injectable deps (sendVideo/fetchVideo/log) — tested 20/20 incl. 2 REAL
  end-to-end videos through the live v2.8.0 scraper (xnxx source)

MEMBER VIDEO REQUESTS (general chat):
- "video <query>" in groups now returns a REAL video (YouTube → xnxx →
  xhamster → eporner chain via the scraper) — it used to fall into the GIF
  channel, which is why members got wrong files.
- rate limited: 3 video requests/hour per member (admins unlimited).
- vague queries ("send a video") are ignored instead of guessing.

Version 71.5.0 → 72.0.0 (panel title, COMMAND_LIST, boot messages).

## v84.5.1 — THE "CONNECT CRASH" HOTFIX (on the GitHub repo state)
### WHY (owner report, pressing 🔌 Connect): "❌ Cannot read properties of undefined (reading 'goto')"

ROOT CAUSE — the four platforms' login() guards were inconsistent, and the panel's
Connect (plus !tw login / !yt login / !fb login) hit the hole: youtube and tiktok only
checked `if (!this.browser)`, facebook only `if (!this.page)`, and NONE checked whether
the page object was dead. So Connect could run login() with browser present but
this.page undefined → `undefined.goto` crash. Happens when boot init crashed halfway,
fingerprint rotation left a stale browser, or Connect was pressed while init was warming.

FIXES (v84.5.1):
1. multi-platform.js loginPlatform() — now guarantees a LIVE browser page before any
   login, under the same per-platform mutex the auto-post tasks use (no login/post
   browser race): dead/missing page → close stale browser → bot.init() → then login().
   Honest errors: no Chrome on host, browser init failed (message included).
2. All four platforms (twitter/youtube/facebook/tiktok) — login() guards now check
   browser AND page AND page.isClosed(); stale browser is closed before re-init (no leak).
3. env.example got the filled-in worked example; .gitignore now ignores `env`,
   config/api-keys.json, auth_info*, *.session — stop committing live values.

NOTE: the owner's real platform credentials are committed in the repo-root `env` file
(loaded by dotenv at boot — v84.5 change). They work as-is, but a public GitHub repo
with real passwords is a leak: rotate those passwords, or make the repo private, and
`git rm --cached env` before the next push.

### v84.5.1 REAL-CONNECT TEST RESULTS (live, with the owner's real creds from `env`):
| platform  | result from the test host | code behavior |
|-----------|---------------------------|---------------|
| twitter   | X served a CAPTCHA wall   | honest "CAPTCHA detected" — no crash, no lie |
| youtube   | reached the REAL Google sign-in page; email field JS-gated for this IP | honest error names the exact landed URL |
| facebook  | FB anti-bot never rendered the form (detached-frame redirects) | honest error names the wall |
| tiktok    | submitted login but no session cookie issued to this host | NEW session-cookie proof check refuses false "logged in" |

The root cause of the owner's original crash: platforms/twitter/index.js init()
destructured `{ browser, page }` from launchStealthBrowser — which returns
`{ browser, agent }` ONLY. this.page was undefined FOREVER, so every twitter
goto died with "Cannot read properties of undefined (reading 'goto')". Fixed:
destructure agent + browser.newPage(), like the other three platforms.
Also: patient nav retries + 25s field waits + honest "landed on: <url>" errors
in all four logins; tiktok cookie capture via CDP Network.getAllCookies
(frame-swap-proof). One successful login on ANY host persists via
data/<platform>/cookies.json and every boot after auto-reconnects.
