// Shared by the API functions. Files starting with "_" aren't deployed as endpoints.
const crypto = require('crypto');

// Constant-time compare (hash first so lengths always match).
function sameCode(a, b) {
  const h = (s) => crypto.createHash('sha256').update(String(s)).digest();
  return crypto.timingSafeEqual(h(a), h(b));
}

// Checks the x-passcode header. Sends the error response itself and returns false if it's wrong.
function checkPasscode(req, res, tag) {
  const expected = process.env.BOTHER_PASSCODE;
  if (!expected) {
    res.status(500).json({ error: 'BOTHER_PASSCODE is not set' });
    return false;
  }
  if (!sameCode(req.headers['x-passcode'] || '', expected)) {
    console.log(`[${tag}] rejected: wrong passcode`);
    res.status(401).json({ error: 'wrong passcode' });
    return false;
  }
  return true;
}

// ---- Small JSON files in the Blob store (public, shared with the picture). ----
const blobConnected = () => !!process.env.BLOB_READ_WRITE_TOKEN;
// Kept in memory for 30 s, so mashing the button or opening the app doesn't read Blob every time.
const cache = {};
async function readJSON(path) {
  if (!blobConnected()) return null;
  const c = cache[path];
  if (c && Date.now() - c.at < 30000) return c.value;
  let value = null;
  try {
    const { head } = require('@vercel/blob');
    const b = await head(path);
    const r = await fetch(`${b.url}?v=${new Date(b.uploadedAt).getTime()}`);
    if (r.ok) value = await r.json();
  } catch {} // not saved yet
  cache[path] = { value, at: Date.now() };
  return value;
}
async function writeJSON(path, value) {
  const { put } = require('@vercel/blob');
  await put(path, JSON.stringify(value), {
    access: 'public', contentType: 'application/json', addRandomSuffix: false, allowOverwrite: true, cacheControlMaxAge: 60,
  });
  cache[path] = { value, at: Date.now() };
}

// ---- The two names. Each phone picks which of the two it belongs to (see public/app.js). ----
// Set from the owner's app (saved in Blob), or with OWNER_NAME / PARTNER_NAME in Vercel.
const NAMES_PATH = 'settings/names.json';
async function names() {
  const saved = (await readJSON(NAMES_PATH)) || {};
  return {
    owner: saved.owner || (process.env.OWNER_NAME || '').trim() || 'Person 1',
    partner: saved.partner || (process.env.PARTNER_NAME || '').trim() || 'Person 2',
  };
}
const saveNames = (n) => writeJSON(NAMES_PATH, n);

// ---- Each phone's push subscription, saved by its app (api/subscribe.js). ----
// The store is public, so the file name is derived from the VAPID private key: nobody can guess it.
// A subscription is useless without that key anyway.
const ROLES = ['owner', 'partner'];
function subPath(role) {
  const h = crypto.createHash('sha256').update(`${process.env.VAPID_PRIVATE_KEY}:${role}`).digest('hex').slice(0, 32);
  return `subscriptions/${role}-${h}.json`;
}
const blobReady = () => blobConnected() && !!process.env.VAPID_PRIVATE_KEY;
const loadSub = (role) => (blobReady() ? readJSON(subPath(role)) : null);
const saveSub = (role, sub) => writeJSON(subPath(role), sub);

// ---- Each phone's leaderboard total, backed up so a reinstall gets it back (api/count.js). ----
const countPath = (role) => `counts/${role}.json`;
async function loadCount(role) {
  const v = await readJSON(countPath(role));
  return v && Number.isInteger(v.count) ? v.count : 0;
}
const saveCount = (role, count) => writeJSON(countPath(role), { count });

module.exports = { names, saveNames, blobConnected, checkPasscode, ROLES, blobReady, loadSub, saveSub, loadCount, saveCount };
