// One page for both phones. Each phone remembers which person it belongs to ("owner" or "partner"),
// picked the first time it's opened, and sends to the other phone.
// The two names come from /api/config (set in Settings, or OWNER_NAME / PARTNER_NAME in Vercel).
const ROLES = {
  partner: {
    to: 'owner',
    me: (n) => n.partner,
    other: (n) => n.owner,
    sheetTitle: () => 'Settings',
    sheetIntro: (n) => `Turn them on so ${n.owner} can bother you too.`,
    sheetDone: (n) => `Couldn’t save it automatically. Send this code to ${n.owner} instead.`,
    notSetUp: (n) => `${n.owner} can’t be bothered right now. Try again later.`,
    expired: (n) => `${n.owner}’s notifications stopped working. Tell them to set them up again.`,
  },
  owner: {
    to: 'partner',
    me: (n) => n.owner,
    other: (n) => n.partner,
    sheetTitle: () => 'Settings',
    sheetIntro: (n) => `Turn them on to get ${n.partner}’s bothers on this phone.`,
    sheetDone: () => 'Couldn’t save it automatically. Save this code as OWNER_SUBSCRIPTION in Vercel, then redeploy.',
    notSetUp: (n) => `${n.partner} hasn’t turned on notifications yet. Ask them to open their app and send you their code.`,
    expired: (n) => `${n.partner}’s notifications stopped working. Ask them to send you a new code.`,
  },
};
// ---- Which person this phone belongs to. ----
// A Home Screen app opens /?role=..., from its manifest, so the choice carries into the installed app.
// /setup.html (the owner's page before there was one page) redirects to /?role=owner.
// A phone that already had a passcode before roles existed is the partner's, so it never has to choose.
const ROLE_STORE = 'bother-role';
(() => {
  const asked = new URLSearchParams(location.search).get('role');
  try {
    if (asked === 'owner' || asked === 'partner') localStorage.setItem(ROLE_STORE, asked);
    else if (!localStorage.getItem(ROLE_STORE) && localStorage.getItem('bother-passcode')) localStorage.setItem(ROLE_STORE, 'partner');
  } catch {}
  if (asked) history.replaceState(null, '', location.pathname + location.hash);
})();
const CHOSEN = (() => { try { return localStorage.getItem(ROLE_STORE); } catch { return null; } })();
const ROLE_KEY = CHOSEN === 'owner' ? 'owner' : 'partner';
const ROLE = ROLES[ROLE_KEY];
function chooseRole(role) {
  try {
    localStorage.setItem(ROLE_STORE, role);
    localStorage.removeItem('bother-sub-saved'); // this phone's notifications now belong to the other slot
  } catch {}
  location.reload();
}

const $ = (id) => document.getElementById(id);
const status = (t) => { $('status').textContent = t; };

if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js');

// ---- Names: remembered on the phone so the button is right from the first frame, then refreshed. ----
const NAMES_KEY = 'bother-names';
let NAMES = (() => { try { return JSON.parse(localStorage.getItem(NAMES_KEY)) || null; } catch { return null; } })();
function applyNames() {
  const other = NAMES ? ROLE.other(NAMES) : '';
  const big = $('big');
  big.replaceChildren('Bother');
  if (other) {
    big.append(document.createElement('br'), other);
    // Long names get smaller so they fit in the circle.
    big.style.fontSize = other.length > 8 ? `max(1.3rem, ${(2.6 * 8 / other.length).toFixed(2)}rem)` : '';
  }
  big.setAttribute('aria-label', other ? `Bother ${other}` : 'Bother');
  // Each phone's Home Screen app is named after the other person, so notifications read "from <them>".
  // iOS reads this when the app is added, so it has to be right before then.
  if (CHOSEN) {
    const appName = NAMES ? ROLE.other(NAMES) : 'Bother Me';
    document.title = appName;
    document.querySelector('meta[name="apple-mobile-web-app-title"]')?.setAttribute('content', appName);
    document.querySelector('link[rel="manifest"]')?.setAttribute('href', `/manifest-${ROLE_KEY}.json`);
  }
  // The "which one are you?" buttons.
  if ($('pickOwner') && NAMES) { $('pickOwner').textContent = NAMES.owner; $('pickPartner').textContent = NAMES.partner; }
  if ($('whoami') && NAMES) $('whoami').textContent = `${ROLE.me(NAMES)}’s phone ·`;
  if ($('sheetTitle')) $('sheetTitle').textContent = ROLE.sheetTitle(NAMES);
}
applyNames();
fetch('/api/config').then((r) => r.ok ? r.json() : null).then((n) => {
  if (!n || !n.owner || !n.partner) return;
  NAMES = n;
  try { localStorage.setItem(NAMES_KEY, JSON.stringify(n)); } catch {}
  applyNames();
}).catch(() => {});
const names = () => NAMES || { owner: 'them', partner: 'them' };

// ---- Picture under the button, from /api/picture (uploaded from the settings sheet). ----
// Whether there was one last time is remembered, so the layout doesn't jump while it loads.
const ART_KEY = 'bother-has-art';
const art = $('art');
document.body.classList.toggle('no-art', localStorage.getItem(ART_KEY) === '0');
art.addEventListener('load', () => { document.body.classList.remove('no-art'); localStorage.setItem(ART_KEY, '1'); });
art.addEventListener('error', () => { document.body.classList.add('no-art'); localStorage.setItem(ART_KEY, '0'); });
const loadArt = (fresh) => { art.src = '/api/picture' + (fresh ? '?t=' + Date.now() : ''); };
loadArt(false);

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
// On a brand-new app with no passcode yet, the first person to open it chooses one (api/passcode.js).
let choosingCode = false;
function setChoosingCode(on) {
  choosingCode = on;
  $('unlockTitle').textContent = on ? 'Choose a passcode' : 'Enter passcode';
  $('unlockHint').hidden = !on;
  $('unlockBtn').textContent = on ? 'Save' : 'Unlock';
  $('code').type = on ? 'text' : 'password';
  $('code').autocomplete = on ? 'new-password' : 'current-password';
  $('code').minLength = on ? 4 : 0;
}
async function checkPasscodeChosen() {
  try {
    const r = await fetch('/api/passcode', { cache: 'no-store' });
    if (r.ok) setChoosingCode(!(await r.json()).set);
  } catch {}
}
$('unlock').addEventListener('submit', async (e) => {
  e.preventDefault();
  const code = $('code').value.trim();
  if (choosingCode) {
    try {
      const r = await fetch('/api/passcode', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code }),
      });
      if (r.status === 409) { setChoosingCode(false); return status('A passcode has already been chosen. Enter it.'); }
      if (!r.ok) return status((await r.json().catch(() => ({}))).error || 'That didn’t save. Try again.');
    } catch { return status('No connection. Try again.'); }
    setChoosingCode(false);
  }
  localStorage.setItem(CODE_KEY, code);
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

// ---- Leaderboard counts. ----
// This phone's own total lives in localStorage. Every bother carries the new total to the other phone,
// whose service worker saves it in IndexedDB as "partner" (see sw.js). Both totals are also backed up
// in Blob (api/count.js), so a reinstalled app gets its total back.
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

async function setPartnerCount(count) {
  const db = await idb();
  await new Promise((res, rej) => {
    const t = db.transaction('kv', 'readwrite');
    t.objectStore('kv').put({ count, at: Date.now() }, 'partner');
    t.oncomplete = () => res();
    t.onerror = () => rej(t.error);
  });
}

// Back up this phone's total a few seconds after the last press, so mashing makes one save, not dozens.
let backupTimer = null;
function backupSoon() { clearTimeout(backupTimer); backupTimer = setTimeout(backupCount, 4000); }
function backupCount(keepalive = false) {
  clearTimeout(backupTimer); backupTimer = null;
  if (!getCode() || !CHOSEN || PREVIEW) return;
  fetch('/api/count', {
    method: 'POST', keepalive,
    headers: { 'x-passcode': getCode(), 'content-type': 'application/json' },
    body: JSON.stringify({ role: ROLE_KEY, count: getMine() }),
  }).catch(() => {});
}
// Closing the app before the timer fires: save now.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && backupTimer) backupCount(true);
  if (document.visibilityState === 'visible') syncCounts();
});
// Compare with the backup: take whichever total is higher, and back ours up if the server is behind.
async function syncCounts() {
  if (!getCode() || !CHOSEN || PREVIEW) return;
  try {
    const r = await fetch('/api/count', { headers: { 'x-passcode': getCode() }, cache: 'no-store' });
    if (!r.ok) return;
    const saved = await r.json();
    const mine = saved[ROLE_KEY] || 0, theirs = saved[ROLE_KEY === 'owner' ? 'partner' : 'owner'] || 0;
    if (mine > getMine()) setMine(mine);
    else if (getMine() > mine) backupCount();
    if (theirs > await partnerCount()) await setPartnerCount(theirs);
    if ($('board').classList.contains('open')) renderBoard();
  } catch {}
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
    if (r.status === 401 || r.status === 428) {
      localStorage.removeItem(CODE_KEY);
      showMode();
      status('That passcode didn’t work. Enter it again.');
    } else if (r.ok) {
      status('Bothered.');
      if (n % MILESTONE === 0) celebrate(n); else sfx.sent();
    } else if (r.status === 409) {
      status(ROLE.notSetUp(names()));
    } else if (body.status === 404 || body.status === 410) {
      status(ROLE.expired(names()));
    } else {
      status('That didn’t go through. Try again.');
    }
  } catch { status('No connection. Try again.'); }
  if (!counted) setMine(getMine() - 1);
  else backupSoon();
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
  <button id="opts" class="corner" aria-label="Settings">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>
    </svg>
  </button>
  <section id="sheet" class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheetTitle">
    <header class="sheet-head">
      <h1 id="sheetTitle"></h1>
    </header>
    <div class="card">
      <h2>Notifications</h2>
      <p class="card-text" id="sheetText"></p>
      <button class="btn primary" id="enable">Turn on notifications</button>
      <textarea id="subOut" readonly hidden aria-label="Your notification code"></textarea>
      <div class="btn-row" id="shareRow" hidden>
        <button class="btn primary" id="share" hidden>Send code</button>
        <button class="btn" id="copy">Copy code</button>
      </div>
      <p class="note" id="sheetStatus" role="status"></p>
    </div>
    <form class="card" id="namesForm">
      <div class="card-head">
        <h2>Names</h2>
        <p class="whoami"><span id="whoami"></span> <button type="button" class="link" id="switchRole">Switch</button></p>
      </div>
      <div class="field-row">
        <label class="field"><span>You</span><input id="meName" maxlength="30" autocomplete="off" autocapitalize="words" required></label>
        <label class="field"><span>Them</span><input id="otherName" maxlength="30" autocomplete="off" autocapitalize="words" required></label>
      </div>
      <button class="btn primary" type="submit" id="namesSave" disabled>Save names</button>
      <p class="note" id="namesStatus" role="status"></p>
    </form>
    <div class="card">
      <h2>Picture</h2>
      <div class="pic-row">
        <div class="thumb"><img id="picThumb" alt="" hidden><span id="picEmpty">None yet</span></div>
        <div class="pic-actions">
          <button class="btn primary" id="picPick">Change</button>
          <button class="btn secondary" id="picDel">Remove</button>
        </div>
      </div>
      <input type="file" id="picFile" accept="image/*" hidden>
      <p class="note" id="picStatus" role="status"></p>
    </div>
  </section>`);
applyNames();

// Leaderboard: both totals, highest first, with a crown for whoever's ahead.
const CROWN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M11.56 3.27a.5.5 0 0 1 .88 0l2.95 5.6a1 1 0 0 0 1.52.3l4.27-3.67a.5.5 0 0 1 .8.52l-2.83 10.25a1 1 0 0 1-.96.73H5.81a1 1 0 0 1-.96-.73L2.02 6.02a.5.5 0 0 1 .8-.52l4.27 3.67a1 1 0 0 0 1.52-.3z"/><path d="M5 21h14" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';
async function renderBoard() {
  const people = [
    { who: ROLE.me(names()), n: getMine() },
    { who: ROLE.other(names()), n: await partnerCount() },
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
const setNote = (id, t, bad) => { $(id).textContent = t; $(id).classList.toggle('bad', !!bad); };
const sheetStatus = (t) => setNote('sheetStatus', t, true);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Runs fn with the button showing it's working, then briefly showing it worked. Keeps the button's width,
// so nothing around it moves. Errors are passed on to the caller.
async function busy(btn, working, fn, done) {
  const label = btn.textContent;
  btn.style.minWidth = btn.offsetWidth + 'px';
  btn.disabled = true;
  btn.classList.add('busy');
  btn.textContent = working;
  try {
    await fn();
    btn.classList.replace('busy', 'ok');
    btn.textContent = done;
    await sleep(1400);
  } finally {
    btn.classList.remove('busy', 'ok');
    btn.textContent = label;
    btn.style.minWidth = '';
    btn.disabled = false;
    btn.dispatchEvent(new Event('settled'));
  }
}

// ---- Notifications: the app saves this phone's subscription on the server itself (api/subscribe.js). ----
// The last one saved is remembered, so it's only sent again when iOS hands out a new one.
const SAVED_KEY = 'bother-sub-saved';
async function currentSub() {
  if (!('PushManager' in window) || Notification.permission !== 'granted') return null;
  const reg = await navigator.serviceWorker.ready;
  return reg.pushManager.getSubscription();
}
let saving = null; // one save at a time, shared by everything that asks
function saveSub(sub) {
  if (localStorage.getItem(SAVED_KEY) === sub.endpoint) return Promise.resolve();
  if (!saving) saving = postSub(sub).finally(() => { saving = null; });
  return saving;
}
async function postSub(sub) {
  const r = await fetch('/api/subscribe', {
    method: 'POST',
    headers: { 'x-passcode': getCode(), 'content-type': 'application/json' },
    body: JSON.stringify({ role: ROLE_KEY, subscription: sub }),
  });
  if (!r.ok) throw new Error('save failed ' + r.status);
  localStorage.setItem(SAVED_KEY, sub.endpoint);
}
// Runs on every open: quietly saves the subscription if it's new or changed.
async function syncSub() {
  try {
    const sub = await currentSub();
    if (sub) await saveSub(sub);
  } catch {}
}

// The notifications card: "off" (button to turn on), "on", or "code" (saving failed: show the code to copy).
let notif = 'off';
function renderNotif() {
  const on = notif === 'on', code = notif === 'code';
  const btn = $('enable');
  btn.hidden = code;
  btn.disabled = on;
  btn.classList.toggle('ok', on);
  btn.textContent = on ? '✓ On' : 'Turn on notifications';
  $('subOut').hidden = $('shareRow').hidden = !code;
  $('sheetText').textContent = on ? `${ROLE.other(names())}’s bothers reach this phone.`
    : code ? ROLE.sheetDone(names()) : ROLE.sheetIntro(names());
}
function setNotif(state, sub) {
  notif = state;
  if (sub) $('subOut').value = JSON.stringify(sub);
  renderNotif();
}
async function saveAndShow(sub) {
  try { await saveSub(sub); setNotif('on'); } catch { setNotif('code', sub); }
}

async function openSheet() {
  for (const id of ['sheetStatus', 'namesStatus', 'picStatus']) setNote(id, '');
  fillNames();
  renderThumb();
  renderNotif();
  setSheetOpen(true);
  $('sheet').scrollTop = 0;
  // Already turned on? Make sure it's saved, and say so.
  try {
    const sub = await currentSub();
    if (sub) await saveAndShow(sub);
  } catch {}
}

// The gear opens settings and, tapped again, closes them (like the trophy and the leaderboard).
function setSheetOpen(open) {
  $('sheet').classList.toggle('open', open);
  document.body.classList.toggle('sheet-open', open);
  $('opts').setAttribute('aria-label', open ? 'Back' : 'Settings');
  if (!open) localStorage.setItem(PROMPTED_KEY, '1');
}
$('opts').addEventListener('click', () => {
  if ($('sheet').classList.contains('open')) setSheetOpen(false); else openSheet();
});

function b64ToBytes(s) {
  const pad = '='.repeat((4 - s.length % 4) % 4);
  const raw = atob((s + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

$('enable').addEventListener('click', async () => {
  const btn = $('enable');
  sheetStatus('');
  if (!('PushManager' in window)) return sheetStatus('Open this app from its Home Screen icon, then try again.');
  btn.disabled = true;
  btn.classList.add('busy');
  btn.textContent = 'Turning on…';
  try {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') throw new Error('Notifications are off. Allow them in Settings → Notifications.');
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      const { key } = await (await fetch('/api/key')).json();
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(key) });
    }
    await saveAndShow(sub);
  } catch (e) {
    sheetStatus(e.message.startsWith('Notifications are off') ? e.message : 'That didn’t work: ' + e.message);
  } finally {
    btn.classList.remove('busy');
    renderNotif();
  }
});

$('share').addEventListener('click', async () => {
  try { await navigator.share({ text: $('subOut').value }); } catch (e) {
    if (e.name !== 'AbortError') sheetStatus('Couldn’t open sharing. Use Copy code instead.');
  }
});
$('copy').addEventListener('click', async () => {
  try { await busy($('copy'), 'Copying…', () => navigator.clipboard.writeText($('subOut').value), '✓ Copied'); }
  catch { $('subOut').select(); sheetStatus('Select the text and copy it manually.'); }
});

// ---- Names: set from either phone ("You" is this phone's person), saved on the server for both. ----
function typedNames() {
  const me = $('meName').value.trim(), other = $('otherName').value.trim();
  return ROLE_KEY === 'owner' ? { owner: me, partner: other } : { owner: other, partner: me };
}
// Save is only tappable when both names are filled in and something changed.
function updateNamesSave() {
  const t = typedNames();
  $('namesSave').disabled = !t.owner || !t.partner || (NAMES && t.owner === NAMES.owner && t.partner === NAMES.partner);
}
function fillNames() {
  if (NAMES) { $('meName').value = ROLE.me(NAMES); $('otherName').value = ROLE.other(NAMES); }
  updateNamesSave();
}
for (const id of ['meName', 'otherName']) $(id).addEventListener('input', () => { setNote('namesStatus', ''); updateNamesSave(); });
$('namesSave').addEventListener('settled', updateNamesSave);
$('namesForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  setNote('namesStatus', '');
  try {
    await busy($('namesSave'), 'Saving…', async () => {
      const r = await fetch('/api/config', {
        method: 'POST',
        headers: { 'x-passcode': getCode(), 'content-type': 'application/json' },
        body: JSON.stringify(typedNames()),
      });
      if (r.status === 401) throw new Error('The passcode didn’t work.');
      if (!r.ok) throw new Error('That didn’t go through. Try again.');
      NAMES = await r.json();
      try { localStorage.setItem(NAMES_KEY, JSON.stringify(NAMES)); } catch {}
      applyNames();
      renderNotif();
    }, '✓ Saved');
  } catch (err) { setNote('namesStatus', err.message, true); }
});

$('switchRole').addEventListener('click', () => {
  const other = ROLE_KEY === 'owner' ? 'partner' : 'owner';
  const who = NAMES ? NAMES[other] : 'the other person';
  if (confirm(`Make this ${who}’s phone? Its button will bother the other person instead.`)) chooseRole(other);
});

// ---- Picture: a preview of the current one, and upload / remove. ----
function renderThumb() {
  const has = !document.body.classList.contains('no-art') && !!art.getAttribute('src');
  $('picThumb').hidden = !has;
  $('picEmpty').hidden = has;
  if (has) $('picThumb').src = art.src;
  $('picDel').disabled = !has;
}
art.addEventListener('load', renderThumb);
art.addEventListener('error', renderThumb);

// Shrink big photos on the phone first, then send them with the passcode.
async function shrink(file) {
  if (file.type === 'image/svg+xml' || file.type === 'image/gif') return file; // keep these as they are
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1200 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  // PNG keeps a transparent background; photos become JPEG to stay small.
  const type = file.type === 'image/png' || file.type === 'image/webp' ? 'image/png' : 'image/jpeg';
  return await new Promise((res) => c.toBlob(res, type, 0.88));
}
async function sendPicture(method, body, type) {
  const r = await fetch('/api/picture', { method, body,
    headers: { 'x-passcode': getCode(), ...(type ? { 'x-content-type': type, 'content-type': 'application/octet-stream' } : {}) } });
  if (r.status === 401) throw new Error('The passcode didn’t work.');
  if (r.status === 413) throw new Error('That picture is too big.');
  if (r.status === 415) throw new Error('That isn’t a picture this app can use.');
  if (!r.ok) throw new Error('That didn’t go through. Try again.');
}
$('picPick').addEventListener('click', () => { setNote('picStatus', ''); $('picFile').click(); });
$('picFile').addEventListener('change', async () => {
  const file = $('picFile').files[0];
  $('picFile').value = '';
  if (!file) return;
  try {
    await busy($('picPick'), 'Uploading…', async () => {
      const img = await shrink(file);
      await sendPicture('POST', img, img.type);
      loadArt(true);
    }, '✓ Updated');
  } catch (e) { setNote('picStatus', e.message || 'That didn’t work.', true); }
});
$('picDel').addEventListener('click', async () => {
  if (!confirm('Remove the picture from both phones?')) return;
  setNote('picStatus', '');
  try {
    await busy($('picDel'), 'Removing…', async () => { await sendPicture('DELETE'); loadArt(true); }, '✓ Removed');
  } catch (e) { setNote('picStatus', e.message, true); }
  renderThumb();
});

// ---- Show the passcode form until a passcode is saved. ----
function showMode() {
  const locked = !getCode() && !PREVIEW;
  const choosing = !locked && !CHOSEN && !PREVIEW;
  document.body.classList.toggle('locked', locked);
  if (locked) checkPasscodeChosen();
  document.body.classList.toggle('choosing', choosing);
  if (PREVIEW) status('Preview: tap the button to replay.');
  if (locked || choosing || PREVIEW) return;
  syncSub();
  syncCounts();
  // The first time, settings open by themselves, to turn on notifications (and set names and a picture).
  if (!localStorage.getItem(PROMPTED_KEY)) openSheet();
}
$('pickOwner').addEventListener('click', () => chooseRole('owner'));
$('pickPartner').addEventListener('click', () => chooseRole('partner'));
showMode();
