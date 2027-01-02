/* ════════════════════════════════════════════════════════════════════
 *  v94 GAMES ENGINE — the boss's numbered-question game + AI invent/refine
 *  Commands (dot or bang):
 *    .game                → random question (mixed, window-respecting)
 *    .game truth|dare|party → pick the category
 *    .game spicy          → 18+ flirty set (only in the NSFW window / admin)
 *    .q 38  /  .game 38   → question #38 from the bank
 *    .game invent <topic> → the AI invents (or refines) a new game and
 *                           saves it to data/games_custom.json
 *    .game list           → saved AI games + bank stats
 *
 *  NOTE (curation): the boss's 386-line list mixes ordinary truth-or-dare
 *  items with prompts soliciting nudes / sex videos / graphic descriptions.
 *  The solicitation + graphic items are NOT in the bank (bot policy);
 *  everything flirty, personal, party and spicy-preference is. Spicy items
 *  are marked sp:true and gated behind the NSFW window like all adult
 *  content in this bot.
 * ════════════════════════════════════════════════════════════════════ */
'use strict';
const fs = require('fs');
const path = require('path');

const CUSTOM_FILE = path.join(__dirname, 'data', 'games_custom.json');

/* ── THE BANK (numbered 1..N, sp = 18+ spicy, gated) ── */
const BANK = [
  /* ── TRUTH — personal / soft (1-70) ── */
  { c:'truth', q:'Birthday? (day + month)' },
  { c:'truth', q:'Your worst mistake ever?' },
  { c:'truth', q:'Your greatest fear?' },
  { c:'truth', q:'Who is your crush right now?' },
  { c:'truth', q:'Best colour?' },
  { c:'truth', q:'Do you or have you smoked?' },
  { c:'truth', q:'Do you drink alcohol?' },
  { c:'truth', q:'Do you go for night parties?' },
  { c:'truth', q:'Last time you cried and what caused it?' },
  { c:'truth', q:'Tell us your dreams.' },
  { c:'truth', q:'Happiest moment of your life?' },
  { c:'truth', q:'Best memory ever?' },
  { c:'truth', q:'Last kiss — and with who?' },
  { c:'truth', q:'Full name (no hiding).' },
  { c:'truth', q:'If you had the chance, would you date me?' },
  { c:'truth', q:'Will you kiss me?' },
  { c:'truth', q:'Kiss or hug?' },
  { c:'truth', q:'Favourite song?' },
  { c:'truth', q:'Favourite movie?' },
  { c:'truth', q:'Ever kissed a same-gender person?' },
  { c:'truth', q:'Send me your number.' },
  { c:'truth', q:'Ever made out?' },
  { c:'truth', q:'Wanna explore me (as a friend)?' },
  { c:'truth', q:'Wanna kiss me?' },
  { c:'truth', q:'Wanna date me?' },
  { c:'truth', q:'Ever been abused?' },
  { c:'truth', q:'Best hobby?' },
  { c:'truth', q:'Tell me 3 of your deepest secrets.' },
  { c:'truth', q:'Favourite body part of the opposite gender?' },
  { c:'truth', q:'Promise to kiss me when we meet?' },
  { c:'truth', q:'Tell me how you really feel about me.' },
  { c:'truth', q:'Tell me a story.' },
  { c:'truth', q:'Do you wear a bra? (ladies only)' },
  { c:'truth', q:'Player or loyal?' },
  { c:'truth', q:'Single or taken?' },
  { c:'truth', q:'Have you ever been played?' },
  { c:'truth', q:'Have you ever played someone?' },
  { c:'truth', q:'Shy or bold?' },
  { c:'truth', q:'Virgin?' },
  { c:'truth', q:'What do you love doing the most?' },
  { c:'truth', q:'Best friend?' },
  { c:'truth', q:'Ever had sex? (truth only)' },
  { c:'truth', q:'Age?' },
  { c:'truth', q:'Are you naughty?' },
  { c:'truth', q:'Naughtiest thing you have ever done?' },
  { c:'truth', q:'Ever exchanged pics with someone?' },
  { c:'truth', q:'Buy me a gift — what would it be?' },
  { c:'truth', q:'Will you let me touch your hand?' },
  { c:'truth', q:'Do you love me? (as a friend)' },
  { c:'truth', q:'Something you will change about yourself?' },
  { c:'truth', q:'Nickname?' },
  { c:'truth', q:'How much do you enjoy parties?' },
  { c:'truth', q:'Tell me things you want from me (friendship).' },
  { c:'truth', q:'What do you like in a girl?' },
  { c:'truth', q:'What do you like in a boy?' },
  { c:'truth', q:'Tell me things you want us to do together.' },
  { c:'truth', q:"What's on your mind right now?" },
  { c:'truth', q:'Will you come over to my place (for a movie)?' },
  { c:'truth', q:"What don't you like about me?" },
  { c:'truth', q:'Did you like your first kiss?' },
  { c:'truth', q:'What are you wearing right now? (describe your outfit)' },
  { c:'truth', q:'Do you like cooking?' },
  { c:'truth', q:'Who is your favourite celebrity?' },
  { c:'truth', q:'Ever had a crush on one of your schoolmates?' },
  { c:'truth', q:'Your worst habit?' },
  { c:'truth', q:'Ever dated two people at the same time?' },
  { c:'truth', q:'Have you ever cheated in an exam?' },
  { c:'truth', q:'When did you have your first relationship?' },
  { c:'truth', q:'Who was your first girlfriend/boyfriend?' },
  { c:'truth', q:'How many times have you been in love?' },

  /* ── SPICY — 18+ flirty preferences, gated (71-125) ── */
  { c:'spicy', sp:true, q:'Do you watch porn?' },
  { c:'spicy', sp:true, q:'Do you love bj? (18+ honest answer)' },
  { c:'spicy', sp:true, q:'Favourite body part on you?' },
  { c:'spicy', sp:true, q:'Are you a naughty texter?' },
  { c:'spicy', sp:true, q:'Do you sex chat?' },
  { c:'spicy', sp:true, q:'If you saw me naked, what would you do?' },
  { c:'spicy', sp:true, q:'What turns you on?' },
  { c:'spicy', sp:true, q:'Ever slept naked?' },
  { c:'spicy', sp:true, q:'Wat turns you on the most in a guy?' },
  { c:'spicy', sp:true, q:'Wat turns you on the most in a girl?' },
  { c:'spicy', sp:true, q:'Promise to watch something naughty with me?' },
  { c:'spicy', sp:true, q:'Are you horny right now? (18+)' },
  { c:'spicy', sp:true, q:'Are you a naughty girl? Prove it in words.' },
  { c:'spicy', sp:true, q:'Are you naughty? Rate yourself 1-10.' },
  { c:'spicy', sp:true, q:'Would you rather spank or be spanked?' },
  { c:'spicy', sp:true, q:'Boobs or bum person?' },
  { c:'spicy', sp:true, q:'Missionary or doggy-style?' },
  { c:'spicy', sp:true, q:'Wet or dry kiss?' },
  { c:'spicy', sp:true, q:'What colour of underwear are you wearing right now?' },
  { c:'spicy', sp:true, q:'What is the colour of the underpants you prefer?' },
  { c:'spicy', sp:true, q:'Where do you like being touched the most?' },
  { c:'spicy', sp:true, q:'Ever had a sex dream? Tell us the safe version.' },
  { c:'spicy', sp:true, q:'Have you ever walked around without underwear on?' },
  { c:'spicy', sp:true, q:'What is the sexiest part of my body?' },
  { c:'spicy', sp:true, q:'When is the last time you touched yourself? (18+)' },
  { c:'spicy', sp:true, q:'Big dicks or normal? (honest)' },
  { c:'spicy', sp:true, q:'Shaved or natural? (preference)' },
  { c:'spicy', sp:true, q:'Will you fuck me? (18+ game answer)' },
  { c:'spicy', sp:true, q:'Do you prefer rough or slow?' },
  { c:'spicy', sp:true, q:'Do you like your partner silent or loud?' },
  { c:'spicy', sp:true, q:'What should a guy do to make you wet? (18+)' },
  { c:'spicy', sp:true, q:'Twerk on my lap in underwear — would you?' },
  { c:'spicy', sp:true, q:'Would you take a shower with me?' },
  { c:'spicy', sp:true, q:'Ass or boobs man?' },
  { c:'spicy', sp:true, q:'Would you have sex with me while somebody is watching us?' },
  { c:'spicy', sp:true, q:'Would you make out with another girl while I watch?' },
  { c:'spicy', sp:true, q:'Would you like it if I sent you flirty pictures of me?' },
  { c:'spicy', sp:true, q:'Are you confident about your body?' },
  { c:'spicy', sp:true, q:'Ever been hot for a teacher?' },
  { c:'spicy', sp:true, q:'Are you a shy guy, sexually?' },
  { c:'spicy', sp:true, q:'What do you wish we did in the bedroom?' },
  { c:'spicy', sp:true, q:'Where do you love to have sex?' },
  { c:'spicy', sp:true, q:'How many times a week would you want it?' },
  { c:'spicy', sp:true, q:'Is there something you would not do in bed?' },
  { c:'spicy', sp:true, q:'Does talking dirty turn you on?' },
  { c:'spicy', sp:true, q:'Are you into phone sex?' },
  { c:'spicy', sp:true, q:'Foreplay or straight to business?' },
  { c:'spicy', sp:true, q:'Do you like it when I take the lead?' },
  { c:'spicy', sp:true, q:'Would you rather dominate or be dominated?' },
  { c:'spicy', sp:true, q:'How long can you last in bed?' },
  { c:'spicy', sp:true, q:'Do you think you are a good kisser?' },
  { c:'spicy', sp:true, q:'Where on your body would you like me to massage?' },
  { c:'spicy', sp:true, q:'Would you kiss me while it rains?' },
  { c:'spicy', sp:true, q:'How dirty is your mind right now (1-10)?' },
  { c:'spicy', sp:true, q:'If we were home alone, what would you do to me?' },
  { c:'spicy', sp:true, q:'Skin to skin or condom?' },
  { c:'spicy', sp:true, q:'Soft, slow and sweet or aggressive and fast?' },
  { c:'spicy', sp:true, q:'Eyes open or closed while kissing?' },
  { c:'spicy', sp:true, q:'Would you ever want to tear my clothes off?' },
  { c:'spicy', sp:true, q:'Hot pants or short skirt on a date?' },
  { c:'spicy', sp:true, q:'Loud or quiet during sex?' },
  { c:'spicy', sp:true, q:'What is your favourite position?' },
  { c:'spicy', sp:true, q:'How do you want me tonight? (18+ words only)' },
  { c:'spicy', sp:true, q:'Have you ever witnessed people having sex?' },
  { c:'spicy', sp:true, q:'What gets you wet instantly? (18+)' },
  { c:'spicy', sp:true, q:'Would you send me your dance video (no clothes off)?' },
  { c:'spicy', sp:true, q:'Is laughing during sex okay, or serious only?' },
  { c:'spicy', sp:true, q:'Describe your ideal night with me (18+ words).' },
  { c:'spicy', sp:true, q:'How often do you watch something naughty?' },

  /* ── DARE — performable, no nudity (126-150) ── */
  { c:'dare', q:'Dance for 30 seconds and send the video.' },
  { c:'dare', q:'Send your best twerk video.' },
  { c:'dare', q:'Sing your favourite song chorus out loud (voice note).' },
  { c:'dare', q:'Call the person above you and say "I love you" loudly.' },
  { c:'dare', q:'Use my picture as your DP for 1 week.' },
  { c:'dare', q:'Send a voice note saying the alphabet in a sexy voice.' },
  { c:'dare', q:'Kiss your hand and post the selfie.' },
  { c:'dare', q:'Do 10 push-ups right now and prove it.' },
  { c:'dare', q:'Post a selfie with no filter.' },
  { c:'dare', q:'Say the alphabet backwards in a voice note.' },
  { c:'dare', q:'Text your crush "hey cutie" and screenshot the reply.' },
  { c:'dare', q:'Whisper something naughty in a voice note (18+ words only).' },
  { c:'dare', q:'Imitate a celebrity until someone guesses who.' },
  { c:'dare', q:'Give a lap dance to your chair (video, clothes ON).' },
  { c:'dare', q:'Post your last saved photo (no cheating).' },
  { c:'dare', q:'Say "I am the naughtiest here" in the group 3 times.' },
  { c:'dare', q:'Send a 10-second shaking dance video.' },
  { c:'dare', q:'Tongue-twister: "she sells seashells" 3 times fast, voice note.' },
  { c:'dare', q:'Talk in a baby voice for your next 3 messages.' },
  { c:'dare', q:'Slap the wall and send the sound.' },
  { c:'dare', q:'Send the emoji that describes your love life.' },
  { c:'dare', q:'Compliment everyone in the group, one by one.' },
  { c:'dare', q:'Change your status to "I got caught playing truth or dare".' },
  { c:'dare', q:'Freestyle rap about the group admin, 30 seconds.' },
  { c:'dare', q:'Send a teasing wink video (keep it clean-ish).' },

  /* ── PARTY / MIXED (151-165) ── */
  { c:'party', q:'Who in this group would survive a zombie movie longest?' },
  { c:'party', q:'Truth or dare — pick one NOW.' },
  { c:'party', q:'Rate the group admin 1-10 (no lying).' },
  { c:'party', q:'Two truths and a lie — group votes for the lie.' },
  { c:'party', q:'If this group had a theme song, what would it be?' },
  { c:'party', q:'Most likely to become rich — who?' },
  { c:'party', q:'Most likely to get married first — who?' },
  { c:'party', q:'Who talks the most in this group?' },
  { c:'party', q:'Describe your week in 3 emojis.' },
  { c:'party', q:'What is the last thing you searched on your phone?' },
  { c:'party', q:'If you were famous, what would you be famous for?' },
  { c:'party', q:'Do you prefer texting or talking on the phone?' },
  { c:'party', q:"What's one thing you can't live without?" },
  { c:'party', q:'Name one celebrity you would want to make out with.' },
  { c:'party', q:'How many kids would you like to have?' },
];

function loadCustom(){
  try { if (fs.existsSync(CUSTOM_FILE)) return JSON.parse(fs.readFileSync(CUSTOM_FILE, 'utf8')) || []; } catch(_e){}
  return [];
}
function saveCustom(list){
  try { fs.mkdirSync(path.dirname(CUSTOM_FILE), { recursive: true }); fs.writeFileSync(CUSTOM_FILE, JSON.stringify(list, null, 2)); } catch(_e){}
}

/* deps injected by server: askAI, log, isNsfwOpen, sendTyping */
let DEPS = { askAI: null, log: function(){}, nsfwOpen: function(){ return false; } };
function initGames(d){ DEPS = Object.assign(DEPS, d || {}); }

function pickRandom(arr, notLast){
  if (!arr || !arr.length) return null;
  let pick = arr[Math.floor(Math.random() * arr.length)];
  if (arr.length > 1 && pick === notLast) pick = arr[(arr.indexOf(pick) + 1) % arr.length];
  return pick;
}

function fmtQuestion(item, n){
  const tag = item.c === 'spicy' ? ' 🔥18+' : item.c === 'dare' ? ' 🎲' : item.c === 'party' ? ' 🎉' : '';
  return '🎮 *Question #' + n + '*' + tag + '\n\n' + item.q + '\n\n_Reply with your answer — or .q ' + (n < BANK.length ? n + 1 : 1) + ' for the next one_';
}

async function handleGamesCommand(chatJid, senderJid, text, opts){
  const isAdmin = !!(opts && opts.isAdmin);
  const mode = (opts && opts.mode) || 'group';
  const t = String(text || '').trim();
  const m = /^[.!](?:game|games|truth|dare|spicy|party|q)\b\s*([\s\S]*)$/i.exec(t);
  if (!m) return false;
  const arg = (m[1] || '').trim();
  const argLow = arg.toLowerCase();
  const spicyOpen = isAdmin || DEPS.nsfwOpen();

  /* .q <n> / .game <n> — numbered bank */
  const num = /^(\d{1,3})$/.exec(arg);
  if (num){
    const n = Math.max(1, Math.min(BANK.length, parseInt(num[1], 10)));
    const item = BANK[n - 1];
    if (item.sp && !spicyOpen){
      return '🔒 That one is 18+ — spicy questions unlock after 9pm (admins anytime). Try .q ' + (n % BANK.length + 1);
    }
    return fmtQuestion(item, n);
  }

  if (!arg || argLow === 'random'){
    const open = BANK.filter(b => !b.sp || spicyOpen);
    /* v105.3 FIX: pickRandom was called TWICE — the number shown came from
     * a second, different pick, so ".q <n>" answered a different question
     * than the one displayed. Pick once, use it for both. */
    const item = pickRandom(open);
    return fmtQuestion(item, BANK.indexOf(item) + 1);
  }
  if (argLow === 'truth'){
    const open = BANK.filter(b => b.c === 'truth');
    const item = pickRandom(open);
    return fmtQuestion(item, BANK.indexOf(item) + 1);
  }
  if (argLow === 'dare'){
    const open = BANK.filter(b => b.c === 'dare');
    const item = pickRandom(open);
    return fmtQuestion(item, BANK.indexOf(item) + 1);
  }
  if (argLow === 'party'){
    const open = BANK.filter(b => b.c === 'party');
    const item = pickRandom(open);
    return fmtQuestion(item, BANK.indexOf(item) + 1);
  }
  if (argLow === 'spicy'){
    if (!spicyOpen) return '🔒 Spicy mode is 18+ — after 9pm only (admins anytime).';
    const open = BANK.filter(b => b.sp);
    const item = pickRandom(open);
    return fmtQuestion(item, BANK.indexOf(item) + 1);
  }
  if (argLow === 'list'){
    const custom = loadCustom();
    const lines = custom.slice(-10).map((g, i) => '  ' + (i + 1) + '. ' + g.name + ' — ' + (g.items || []).length + ' prompts');
    return '🎮 *Games*\nBank: ' + BANK.length + ' questions (truth · spicy18+ · dare · party)\n' +
      (custom.length ? 'AI games saved:\n' + lines.join('\n') : 'No AI games saved yet — .game invent <topic>') +
      '\n\nHow to play: .game · .game truth · .game spicy · .game dare · .game party · .q 42';
  }

  /* .game invent <topic> — the AI invents or REFINES an existing game */
  const inv = /^(invent|create|make|new|refine)\s+([\s\S]{2,120})$/i.exec(arg);
  if (inv){
    const topic = inv[2].trim();
    if (!DEPS.askAI) return 'AI is offline right now — try again later.';
    const custom = loadCustom();
    const similar = custom.find(g => g.name && g.name.toLowerCase().includes(topic.toLowerCase().split(/\s+/)[0].toLowerCase()));
    const prompt = 'Create a WhatsApp party game about "' + topic + '". ' +
      (similar ? 'An older version named "' + similar.name + '" exists — REFINE and improve it.' : 'Invent it fresh.') + ' ' +
      'Output JSON only: {"name":"short game name","items":["prompt 1","prompt 2", ... 8 to 12 prompts]}. ' +
      'Prompts must be fun, performable or answerable in chat. No nudity demands, no illegal acts. Keep every prompt under 20 words.';
    try {
      const raw = await DEPS.askAI(prompt, 'You are a party-game designer. Output ONLY the JSON object, no markdown fences.');
      const mm = /\{[\s\S]*\}/.exec(String(raw || ''));
      if (mm){
        const g = JSON.parse(mm[0]);
        if (g && g.name && Array.isArray(g.items) && g.items.length){
          g.items = g.items.map(x => String(x).slice(0, 140));
          g.by = senderJid; g.at = Date.now(); g.topic = topic;
          const idx = custom.findIndex(c => c.name === g.name);
          if (idx >= 0) custom[idx] = g; else custom.push(g);
          if (custom.length > 60) custom.splice(0, custom.length - 60);
          saveCustom(custom);
          const head = '🎮 *' + g.name + '*' + (similar ? ' (refined)' : ' (NEW — AI invented)') + '\n\n';
          const body = g.items.map((it, i) => (i + 1) + '. ' + it).join('\n');
          return head + body + '\n\n_Play it: .game play ' + g.name + '  ·  saved to my game shelf_';
        }
      }
    } catch(e){ DEPS.log('warn', 'games', 'invent failed: ' + e.message); }
    return 'Could not invent that game right now — try again in a minute.';
  }

  /* .game play <name> — play a saved AI game */
  const play = /^play\s+([\s\S]{2,60})$/i.exec(arg);
  if (play){
    const custom = loadCustom();
    const g = custom.find(c => c.name && c.name.toLowerCase().includes(play[1].trim().toLowerCase()));
    if (!g) return 'No saved game like that. .game list shows the shelf.';
    const i = Math.floor(Math.random() * g.items.length);
    return '🎮 *' + g.name + '* — round ' + (i + 1) + '/' + g.items.length + '\n\n' + g.items[i];
  }

  return '🎮 *Games*\n.game — random · .game truth · .game spicy (18+ after 9pm) · .game dare · .game party\n.q 1-' + BANK.length + ' — numbered bank\n.game invent <topic> — AI invents a new game\n.game play <name> — play a saved AI game';
}

module.exports = { initGames, handleGamesCommand, BANK };
