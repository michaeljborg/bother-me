// Shared by both phones' pages. <body data-role="her"> is her page (index.html),
// <body data-role="him"> is yours (setup.html, the "Alex" app). Each one sends to the other phone.
const ROLES = {
  her: {
    to: 'him',
    sheetTitle: 'Get bothered back',
    sheetIntro: 'Turn on notifications, then send Sam your code so he can bother you too.',
    sheetDone: 'Send this code to Sam. Once he adds it, his bothers reach you.',
    notSetUp: 'He can’t be bothered right now. Try again later.',
    expired: 'His notifications stopped working. Tell him to set them up again.',
    autoPrompt: true, // her first open after this update shows the sheet once
  },
  him: {
    to: 'her',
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

// ---- The big button: sends a bother to the other phone. ----
$('big').addEventListener('click', async () => {
  if (navigator.vibrate) navigator.vibrate(40);
  status('Sending…');
  try {
    const r = await fetch('/api/bother', {
      method: 'POST',
      headers: { 'x-passcode': getCode(), 'content-type': 'application/json' },
      body: JSON.stringify({ to: ROLE.to }),
    });
    const body = await r.json().catch(() => ({}));
    if (r.status === 401) {
      localStorage.removeItem(CODE_KEY);
      showMode();
      status('That passcode didn’t work. Enter it again.');
    } else if (r.ok) {
      status('Bothered.');
    } else if (r.status === 409) {
      status(ROLE.notSetUp);
    } else if (body.status === 404 || body.status === 410) {
      status(ROLE.expired);
    } else {
      status('That didn’t go through. Try again.');
    }
  } catch { status('No connection. Try again.'); }
});

// ---- Notifications sheet, opened from the corner button. ----
document.body.insertAdjacentHTML('beforeend', `
  <button id="opts" aria-label="Notifications">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>
    </svg>
  </button>
  <section id="sheet" role="dialog" aria-modal="true" aria-labelledby="sheetTitle">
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
  const locked = !getCode();
  document.body.classList.toggle('locked', locked);
  if (!locked && ROLE.autoPrompt && !localStorage.getItem(PROMPTED_KEY)) openSheet();
}
showMode();
