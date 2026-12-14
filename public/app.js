// Shared by both phones' pages. <body data-role="her"> is her page (index.html),
// <body data-role="him"> is yours (setup.html, the "Alex" app). Each one sends to the other phone.
const ROLES = {
  her: {
    to: 'him',
    me: 'Alex',
    partner: 'Sam',
    sheetTitle: 'Get bothered back',
    sheetIntro: 'Turn on notifications, then send Sam your code so he can bother you too.',
    sheetDone: 'Send this code to Sam. Once he adds it, his bothers reach you.',
    notSetUp: 'He can’t be bothered right now. Try again later.',
    expired: 'His notifications stopped working. Tell him to set them up again.',
    autoPrompt: true, // her first open after this update shows the sheet once
  },
  him: {
    to: 'her',
    me: 'Sam',
    partner: 'Alex',
    sheetTitle: 'Notifications',
    sheetIntro: 'Turn on notifications on this phone to get her bothers.',
    sheetDone: 'Save this code as MY_SUBSCRIPTION in Vercel, then redeploy.',
    notSetUp: 'She hasn’t turned on notifications yet. Ask her to open her app and send you her code.',
    expired: 'Her notifications stopped working. Ask her to send you a new code.',
    autoPrompt: false,
  },
};
const ROLE = ROLES[document.body.dataset.role] || ROLES.her;

const $ = (id) => document.getElementById(id);
const status = (t) => { $('status').textContent = t; };

if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js');

// No zooming: iOS ignores user-scalable=no in some cases, so also block its pinch and double-tap gestures.
for (const ev of ['gesturestart', 'gesturechange', 'dblclick']) {
  document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
}

// ---- Passcode: entered once, remembered on this device. ----
// A link like /#code=XYZ saves it automatically, then hides it from the address bar.
const CODE_KEY = 'bother-passcode';
const getCode = () => localStorage.getItem(CODE_KEY) || '';
if (location.hash.startsWith('#code=')) {
  try { localStorage.setItem(CODE_KEY, decodeURIComponent(location.hash.slice(6))); } catch {}
  history.replaceState(null, '', location.pathname);
}
$('unlock').addEventListener('submit', (e) => {
  e.preventDefault();
  localStorage.setItem(CODE_KEY, $('code').value.trim());
  $('code').value = '';
  status('');
  showMode();
});

// ---- Sounds, made in code so there's nothing to download. ----
// iPhone plays these only when the ringer switch is on.
const sfx = (() => {
  let ctx, noise;
  const audio = () => {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!ctx) ctx = new AC();
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  };
  // One short burst of fading noise, reused for the "click" at the start of every press.
  const noiseBuf = (c) => {
    if (noise) return noise;
    const len = Math.floor(c.sampleRate * 0.02);
    noise = c.createBuffer(1, len, c.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3;
    return noise;
  };
  const tone = (c, type, f0, f1, at, len, vol) => {
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, at);
    o.frequency.exponentialRampToValueAtTime(f1, at + len * 0.8);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    o.connect(g).connect(c.destination);
    o.start(at); o.stop(at + len + 0.02);
  };
  return {
    // Press: a bright click on top of a deep "thock". Pitch wobbles a little so mashing doesn't sound robotic.
    press() {
      const c = audio(); if (!c) return;
      const t = c.currentTime, wob = 0.94 + Math.random() * 0.12;
      tone(c, 'triangle', 340 * wob, 85 * wob, t, 0.12, 0.55);
      const n = c.createBufferSource(), bp = c.createBiquadFilter(), g = c.createGain();
      n.buffer = noiseBuf(c); bp.type = 'bandpass'; bp.frequency.value = 2600; bp.Q.value = 0.9; g.gain.value = 0.4;
      n.connect(bp).connect(g).connect(c.destination); n.start(t);
    },
    // Delivered: two quick rising notes.
    sent() {
      const c = audio(); if (!c) return;
      const t = c.currentTime;
      tone(c, 'sine', 880, 880, t, 0.14, 0.16);
      tone(c, 'sine', 1320, 1320, t + 0.09, 0.22, 0.16);
    },
    // Milestone, part 1: a drumroll that speeds up and swells, about 1.1 s.
    drumroll() {
      const c = audio(); if (!c) return;
      const t0 = c.currentTime;
      let t = 0, gap = 0.11, i = 0;
      while (t < 1.05) {
        const n = c.createBufferSource(), lp = c.createBiquadFilter(), g = c.createGain();
        n.buffer = noiseBuf(c); lp.type = 'lowpass'; lp.frequency.value = 900 + i * 40;
        g.gain.value = 0.25 + (t / 1.05) * 0.6;
        n.connect(lp).connect(g).connect(c.destination); n.start(t0 + t);
        tone(c, 'triangle', 160, 90, t0 + t, 0.06, 0.12 + (t / 1.05) * 0.2);
        t += gap; gap = Math.max(0.03, gap * 0.9); i++;
      }
    },
    // Milestone, part 2: a boom, then a fanfare that climbs, lands on a big held chord and sparkles.
    fanfare() {
      const c = audio(); if (!c) return;
      const t = c.currentTime;
      tone(c, 'sine', 140, 38, t, 0.7, 0.9);                       // boom
      const n = c.createBufferSource(), g = c.createGain();
      n.buffer = noiseBuf(c); g.gain.value = 0.9; n.connect(g).connect(c.destination); n.start(t);
      const run = [523, 659, 784, 1047, 784, 1047, 1319];
      run.forEach((f, i) => tone(c, 'triangle', f, f, t + 0.15 + i * 0.1, 0.2, 0.22));
      const hold = t + 0.15 + run.length * 0.1;
      for (const f of [262, 523, 659, 784, 1047]) {
        tone(c, 'triangle', f, f, hold, 1.8, 0.09);
        tone(c, 'sine', f * 1.003, f * 1.003, hold, 1.8, 0.06);    // slight detune for a fuller sound
      }
      for (let i = 0; i < 8; i++) {                                // sparkles on top
        const f = 1568 + Math.random() * 1600;
        tone(c, 'sine', f, f * 1.2, hold + 0.3 + i * 0.16 + Math.random() * 0.05, 0.15, 0.05);
      }
    },
  };
})();

// ---- Milestone: every 1,000th bother gets a full show, about 7 seconds long. ----
// 0–1.1 s: lights dim, the button trembles and glows, drumroll.
// 1.1 s:   flash, shake, boom: confetti blasts out of the button and the number counts up.
// 1.8 s:   confetti cannons from both bottom corners.  2.6 s: confetti rains from the top.
// ~6 s:    everything fades away.
const MILESTONE = 1000;
let party = null; // the running celebration, so a replay can clear it first
function celebrate(n) {
  if (party) party.stop();
  const timers = [], els = [];
  let raf = 0;
  const at = (ms, fn) => timers.push(setTimeout(fn, ms));
  const add = (el) => { document.body.appendChild(el); els.push(el); return el; };
  const stop = () => {
    timers.forEach(clearTimeout); cancelAnimationFrame(raf); els.forEach((e) => e.remove());
    big.classList.remove('charging'); document.body.classList.remove('shake'); party = null;
  };
  party = { stop };
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const box = big.getBoundingClientRect();
  // From the button's middle, or low in the middle of the screen if the button isn't showing (passcode form).
  const ox = box.width ? box.left + box.width / 2 : innerWidth / 2;
  const oy = box.width ? box.top + box.height / 2 : innerHeight * 0.65;

  // Lights down, with a spotlight on the button.
  const dim = add(document.createElement('div'));
  dim.className = 'mdim';
  dim.style.setProperty('--x', ox + 'px'); dim.style.setProperty('--y', oy + 'px');

  // Build-up.
  sfx.drumroll();
  if (navigator.vibrate) navigator.vibrate([30, 70, 30, 60, 30, 50, 30, 40, 30, 30, 30, 20, 30, 20, 30]);
  if (!calm) big.classList.add('charging');

  // The big moment.
  at(1100, () => {
    big.classList.remove('charging');
    sfx.fanfare();
    if (navigator.vibrate) navigator.vibrate([250, 80, 120, 80, 400]);
    add(Object.assign(document.createElement('div'), { className: 'mflash' }));
    if (!calm) {
      document.body.classList.add('shake');
      at(1700, () => document.body.classList.remove('shake'));
      for (let i = 0; i < 3; i++) at(1100 + i * 140, () => {
        const r = add(document.createElement('div'));
        r.className = 'mshock';
        r.style.left = ox + 'px'; r.style.top = oy + 'px';
      });
    }

    const banner = add(document.createElement('div'));
    banner.className = 'milestone';
    banner.innerHTML = '<span class="mstar">★ ★ ★</span><span class="mnum"></span><span class="mlabel">bothers!</span>';
    const num = banner.querySelector('.mnum');
    // Count up from 0 to the milestone, slowing down as it gets there.
    const t0 = performance.now(), dur = calm ? 0 : 1000;
    (function count(now) {
      const p = dur ? Math.min(1, (now - t0) / dur) : 1;
      num.textContent = Math.round(n * (1 - (1 - p) ** 3)).toLocaleString();
      if (p < 1) requestAnimationFrame(count); else banner.classList.add('landed');
    })(t0);
  });
  at(7000, stop);
  if (calm) return;

  // Confetti, all drawn on one canvas over the whole page.
  const cv = add(document.createElement('canvas'));
  cv.className = 'confetti';
  const dpr = window.devicePixelRatio || 1;
  cv.width = innerWidth * dpr; cv.height = innerHeight * dpr;
  const g = cv.getContext('2d');
  g.scale(dpr, dpr);
  const css = getComputedStyle(document.documentElement);
  const colors = [css.getPropertyValue('--btn').trim(), '#FFC83D', '#7C5CFF', '#3DDC97', '#FF8AD8', '#FFFFFF', '#FFD700'];
  const bits = [];
  const spawn = (count, x, y, angle, spread, speed, kind) => {
    for (let i = 0; i < count; i++) {
      const a = angle + (Math.random() - 0.5) * spread;
      const v = speed * (0.55 + Math.random() * 0.7);
      const shape = Math.random();
      bits.push({ x: typeof x === 'function' ? x() : x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        r: Math.random() * 6.3, vr: (Math.random() - 0.5) * 0.4, sway: Math.random() * 6.3,
        w: 6 + Math.random() * 7, h: 4 + Math.random() * 7, c: colors[(Math.random() * colors.length) | 0],
        shape: kind === 'rain' && shape < 0.25 ? 'heart' : shape < 0.3 ? 'dot' : shape < 0.4 ? 'star' : 'paper',
        drag: kind === 'rain' ? 0.96 : 0.985, grav: kind === 'rain' ? 0.06 : 0.3 });
    }
  };
  const UP = -Math.PI / 2;
  at(1100, () => spawn(220, ox, oy, UP, Math.PI * 2, 17, 'burst'));              // blast in every direction
  at(1800, () => { spawn(110, 0, innerHeight, UP + 0.55, 0.5, 24, 'cannon');      // left corner cannon
                   spawn(110, innerWidth, innerHeight, UP - 0.55, 0.5, 24, 'cannon'); });
  for (let i = 0; i < 6; i++) at(2600 + i * 300, () => spawn(30, () => Math.random() * innerWidth, -20, Math.PI / 2, 0.6, 2, 'rain'));

  const heart = (s) => { g.beginPath(); g.moveTo(0, s * 0.3);
    g.bezierCurveTo(-s, -s * 0.4, -s * 0.4, -s, 0, -s * 0.35); g.bezierCurveTo(s * 0.4, -s, s, -s * 0.4, 0, s * 0.3); g.fill(); };
  const star = (s) => { g.beginPath();
    for (let i = 0; i < 10; i++) { const r = i % 2 ? s * 0.45 : s, a = i * Math.PI / 5 - Math.PI / 2; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    g.fill(); };
  const start = performance.now();
  (function frame(now) {
    const t = now - start;
    g.clearRect(0, 0, innerWidth, innerHeight);
    g.globalAlpha = Math.min(1, Math.max(0, (7000 - t) / 1200)); // fade out over the last 1.2 s
    for (const b of bits) {
      b.vy += b.grav; b.vx *= b.drag; b.vy *= b.drag;
      b.sway += 0.08;
      b.x += b.vx + Math.sin(b.sway) * 0.6; b.y += b.vy; b.r += b.vr;
      if (b.y > innerHeight + 30) continue;
      g.save(); g.translate(b.x, b.y); g.rotate(b.r); g.fillStyle = b.c;
      if (b.shape === 'dot') { g.beginPath(); g.arc(0, 0, b.w / 2, 0, 7); g.fill(); }
      else if (b.shape === 'heart') heart(b.w * 0.9);
      else if (b.shape === 'star') star(b.w * 0.8);
      else g.fillRect(-b.w / 2, -b.h / 2, b.w, b.h * Math.abs(Math.cos(b.r * 2))); // paper flutter
      g.restore();
    }
    if (t < 7000) raf = requestAnimationFrame(frame);
  })(start);
}
// Preview mode: open the page with #party on the end. It skips the passcode, plays the celebration once,
// and then every press of the button replays it instead of sending a bother.
const PREVIEW = location.hash === '#party';
if (PREVIEW) addEventListener('load', () => setTimeout(() => celebrate(MILESTONE), 400));

// ---- Press animation, driven by the touch so it shows even on the quickest tap. ----
const big = $('big');
let downAt = 0;
function popRing() {
  const r = document.createElement('span');
  r.className = 'ring';
  r.addEventListener('animationend', () => r.remove());
  $('bother').appendChild(r);
}
function pressDown() {
  downAt = performance.now();
  big.classList.add('pressed');
  popRing();
  sfx.press();
}
function pressUp() {
  // Hold the pressed look for at least 70 ms so a quick tap still visibly sinks before springing back.
  const wait = Math.max(0, 70 - (performance.now() - downAt));
  setTimeout(() => big.classList.remove('pressed'), wait);
}
big.addEventListener('pointerdown', pressDown);
for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) big.addEventListener(ev, pressUp);

// ---- Leaderboard counts, kept on the phones with no database. ----
// This phone's own total lives in localStorage. Every bother carries the new total to the other phone,
// whose service worker saves it in IndexedDB as "partner" (see sw.js).
const COUNT_KEY = 'bother-count';
const getMine = () => parseInt(localStorage.getItem(COUNT_KEY), 10) || 0;
const setMine = (n) => localStorage.setItem(COUNT_KEY, String(Math.max(0, n)));

function idb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('bother', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function partnerCount() {
  try {
    const db = await idb();
    const v = await new Promise((res, rej) => {
      const q = db.transaction('kv').objectStore('kv').get('partner');
      q.onsuccess = () => res(q.result);
      q.onerror = () => rej(q.error);
    });
    return v ? v.count : 0;
  } catch { return 0; }
}

// ---- The big button: sends a bother to the other phone. ----
big.addEventListener('click', async (e) => {
  if (PREVIEW) { if (e.detail === 0) { pressDown(); pressUp(); } status('Preview: tap to replay.'); return celebrate(MILESTONE); }
  if (e.detail === 0) { pressDown(); pressUp(); } // keyboard press: no touch, so animate here
  if (navigator.vibrate) navigator.vibrate(40);
  status('Sending…');
  // Count the press straight away so rapid presses each carry their own total; undo it if the send fails.
  const n = getMine() + 1;
  setMine(n);
  let counted = false;
  try {
    const r = await fetch('/api/bother', {
      method: 'POST',
      headers: { 'x-passcode': getCode(), 'content-type': 'application/json' },
      body: JSON.stringify({ to: ROLE.to, count: n }),
    });
    const body = await r.json().catch(() => ({}));
    counted = r.ok;
    if (r.status === 401) {
      localStorage.removeItem(CODE_KEY);
      showMode();
      status('That passcode didn’t work. Enter it again.');
    } else if (r.ok) {
      status('Bothered.');
      if (n % MILESTONE === 0) celebrate(n); else sfx.sent();
    } else if (r.status === 409) {
      status(ROLE.notSetUp);
    } else if (body.status === 404 || body.status === 410) {
      status(ROLE.expired);
    } else {
      status('That didn’t go through. Try again.');
    }
  } catch { status('No connection. Try again.'); }
  if (!counted) setMine(getMine() - 1);
});

// ---- Corner buttons and their sheets. ----
document.body.insertAdjacentHTML('beforeend', `
  <button id="trophy" class="corner" aria-label="Leaderboard">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/>
      <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/>
      <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>
    </svg>
  </button>
  <section id="board" class="sheet" role="dialog" aria-modal="true" aria-labelledby="boardTitle">
    <h1 id="boardTitle">Leaderboard</h1>
    <div id="ranks"></div>
  </section>
  <button id="opts" class="corner" aria-label="Notifications">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>
    </svg>
  </button>
  <section id="sheet" class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheetTitle">
    <h1 id="sheetTitle"></h1>
    <p id="sheetText"></p>
    <button class="plain solid" id="enable">Turn on notifications</button>
    <textarea id="subOut" readonly hidden aria-label="Your notification code"></textarea>
    <div class="row" id="shareRow" hidden>
      <button class="plain solid" id="share" hidden>Send code</button>
      <button class="plain" id="copy">Copy code</button>
    </div>
    <p id="sheetStatus" role="status"></p>
    <button class="plain" id="closeSheet">Close</button>
  </section>`);
$('sheetTitle').textContent = ROLE.sheetTitle;

// Leaderboard: both totals, highest first, with a crown for whoever's ahead.
const CROWN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M11.56 3.27a.5.5 0 0 1 .88 0l2.95 5.6a1 1 0 0 0 1.52.3l4.27-3.67a.5.5 0 0 1 .8.52l-2.83 10.25a1 1 0 0 1-.96.73H5.81a1 1 0 0 1-.96-.73L2.02 6.02a.5.5 0 0 1 .8-.52l4.27 3.67a1 1 0 0 0 1.52-.3z"/><path d="M5 21h14" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';
async function renderBoard() {
  const people = [
    { who: ROLE.me, n: getMine() },
    { who: ROLE.partner, n: await partnerCount() },
  ].sort((a, b) => b.n - a.n);
  const tied = people[0].n === people[1].n;
  $('ranks').replaceChildren(...people.map((p, i) => {
    const lead = i === 0 && !tied;
    const row = document.createElement('div');
    row.className = 'rank' + (lead ? ' lead' : '');
    const crown = document.createElement('span');
    crown.className = 'crown';
    if (lead) crown.innerHTML = CROWN;
    row.appendChild(crown);
    for (const [cls, text] of [['who', p.who], ['num', p.n.toLocaleString()]]) {
      const s = document.createElement('span');
      s.className = cls;
      s.textContent = text;
      row.appendChild(s);
    }
    return row;
  }));
}
// The trophy opens the leaderboard and, tapped again, closes it.
$('trophy').addEventListener('click', () => {
  const open = !$('board').classList.contains('open');
  if (open) renderBoard();
  $('board').classList.toggle('open', open);
  document.body.classList.toggle('board-open', open);
  $('trophy').setAttribute('aria-label', open ? 'Back' : 'Leaderboard');
});
// A bother arriving while the leaderboard is open updates it right away.
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('message', (e) => {
    if (e.data && e.data.type === 'count' && $('board').classList.contains('open')) renderBoard();
  });
}
if (navigator.share) $('share').hidden = false;

const PROMPTED_KEY = 'notify-prompted';
const sheetStatus = (t) => { $('sheetStatus').textContent = t; };

function showCode(sub) {
  $('subOut').value = JSON.stringify(sub);
  $('subOut').hidden = false;
  $('shareRow').hidden = false;
  $('enable').hidden = true;
  $('sheetText').textContent = ROLE.sheetDone;
}

async function openSheet() {
  $('sheetText').textContent = ROLE.sheetIntro;
  sheetStatus('');
  $('sheet').classList.add('open');
  // Already turned on? Show the existing code straight away instead of subscribing again.
  try {
    if ('PushManager' in window && Notification.permission === 'granted') {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) showCode(sub);
    }
  } catch {}
}

$('opts').addEventListener('click', openSheet);
$('closeSheet').addEventListener('click', () => {
  $('sheet').classList.remove('open');
  localStorage.setItem(PROMPTED_KEY, '1');
});

function b64ToBytes(s) {
  const pad = '='.repeat((4 - s.length % 4) % 4);
  const raw = atob((s + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

$('enable').addEventListener('click', async () => {
  try {
    if (!('PushManager' in window)) return sheetStatus('Open this app from its Home Screen icon, then try again.');
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') return sheetStatus('Notifications are off. Allow them in Settings → Notifications.');
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      const { key } = await (await fetch('/api/key')).json();
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(key) });
    }
    showCode(sub);
    sheetStatus('Notifications on.');
  } catch (e) { sheetStatus('That didn’t work: ' + e.message); }
});

$('share').addEventListener('click', async () => {
  try { await navigator.share({ text: $('subOut').value }); sheetStatus('Sent.'); }
  catch (e) { if (e.name !== 'AbortError') sheetStatus('Couldn’t open sharing. Use Copy code instead.'); }
});

$('copy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText($('subOut').value); sheetStatus('Copied.'); }
  catch { $('subOut').select(); sheetStatus('Select the text and copy it manually.'); }
});

// ---- Show the passcode form until a passcode is saved. ----
function showMode() {
  const locked = !getCode() && !PREVIEW;
  document.body.classList.toggle('locked', locked);
  if (PREVIEW) status('Preview: tap the button to replay.');
  if (!locked && !PREVIEW && ROLE.autoPrompt && !localStorage.getItem(PROMPTED_KEY)) openSheet();
}
showMode();
