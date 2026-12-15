// Shared by the API functions. Files starting with "_" aren't deployed as endpoints.
const crypto = require('crypto');

// Constant-time compare (hash first so lengths always match).
function sameCode(a, b) {
  const h = (s) => crypto.createHash('sha256').update(String(s)).digest();
  return crypto.timingSafeEqual(h(a), h(b));
}

// ---- The passcode. ----
// Set as BOTHER_PASSCODE in Vercel, or else chosen in the app the first time it's opened (api/passcode.js)
// and kept in Blob as a salted hash.
const hashCode = (code, salt) => crypto.scryptSync(String(code), salt, 32).toString('hex');
async function savedPasscode() {
  if (process.env.BOTHER_PASSCODE || !blobConnected()) return null;
  return loadSecret('passcode');
}
const passcodeSet = async () => !!process.env.BOTHER_PASSCODE || !!(await savedPasscode());
async function savePasscode(code) {
  const salt = crypto.randomBytes(16).toString('hex');
  return createSecret('passcode', { salt, hash: hashCode(code, salt) });
}
const okCodes = new Set(); // codes already checked against the saved hash, so mashing doesn't redo the slow hash
async function passcodeMatches(given) {
  if (process.env.BOTHER_PASSCODE) return sameCode(given, process.env.BOTHER_PASSCODE);
  const saved = await savedPasscode();
  if (!saved) return false;
  const key = crypto.createHash('sha256').update(`${saved.salt}:${given}`).digest('hex');
  if (okCodes.has(key)) return true;
  const ok = sameCode(hashCode(given, saved.salt), saved.hash);
  if (ok) okCodes.add(key);
  return ok;
}

// Checks the x-passcode header. Sends the error response itself and returns false if it's wrong.
async function checkPasscode(req, res, tag) {
  if (!process.env.BOTHER_PASSCODE && !blobConnected()) {
    res.status(500).json({ error: 'connect a Blob store, or set BOTHER_PASSCODE' });
    return false;
  }
  if (!(await passcodeSet())) {
    res.status(428).json({ error: 'no passcode chosen yet' });
    return false;
  }
  if (!(await passcodeMatches(req.headers['x-passcode'] || ''))) {
    console.log(`[${tag}] rejected: wrong passcode`);
    res.status(401).json({ error: 'wrong passcode' });
    return false;
  }
  return true;
}

// ---- Small JSON files in the Blob store (public, shared with the picture). ----
// Connected with a token, or (for stores connected more recently) with the store id and Vercel's OIDC login.
const blobConnected = () => !!(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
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

// ---- Secrets kept in the Blob store: the push keys and the passcode, when they aren't set in Vercel. ----
// Each file gets a random suffix in its name, so its public address can't be guessed. Finding it takes
// list(), which needs the store's credentials. If two were ever saved at once, the oldest one counts.
const secrets = {};
async function loadSecret(name) {
  if (secrets[name]) return secrets[name];
  const { list } = require('@vercel/blob');
  const { blobs } = await list({ prefix: `secrets/${name}-` });
  if (!blobs.length) return null;
  blobs.sort((a, b) => new Date(a.uploadedAt) - new Date(b.uploadedAt));
  const r = await fetch(blobs[0].url);
  if (!r.ok) return null;
  return (secrets[name] = await r.json());
}
async function createSecret(name, value) {
  const { put } = require('@vercel/blob');
  await put(`secrets/${name}.json`, JSON.stringify(value), {
    access: 'public', contentType: 'application/json', addRandomSuffix: true, cacheControlMaxAge: 60,
  });
  delete secrets[name];
  return loadSecret(name);
}

// ---- The push (VAPID) keys: from Vercel if set, otherwise made on first use and kept in Blob. ----
async function vapidKeys() {
  const { VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey } = process.env;
  if (publicKey && privateKey) return { publicKey, privateKey };
  if (!blobConnected()) return null;
  return (await loadSecret('vapid')) || createSecret('vapid', require('web-push').generateVAPIDKeys());
}

// ---- The two names. Each phone picks which of the two it belongs to (see public/app.js). ----
// Set in either phone's Settings and saved in Blob.
const NAMES_PATH = 'settings/names.json';
async function names() {
  const saved = (await readJSON(NAMES_PATH)) || {};
  return {
    owner: saved.owner || 'Person 1',
    partner: saved.partner || 'Person 2',
  };
}
const saveNames = (n) => writeJSON(NAMES_PATH, n);

// ---- The picture under the button: one file called "portrait". ----
// Its direct address, with the upload time added so a new picture is never served from an old cache.
// The phones load it from there, so opening the app doesn't wait on a function.
const PICTURE_PATH = 'portrait';
async function pictureUrl() {
  if (!blobConnected()) return null;
  try {
    const b = await require('@vercel/blob').head(PICTURE_PATH);
    return `${b.url}?v=${new Date(b.uploadedAt).getTime()}`;
  } catch { return null; } // none uploaded
}

// ---- Each phone's push subscription, saved by its app (api/subscribe.js). ----
// The store is public, so the file name is derived from the private push key: nobody can guess it.
// A subscription is useless without that key anyway.
const ROLES = ['owner', 'partner'];
async function subPath(role) {
  const { privateKey } = await vapidKeys();
  const h = crypto.createHash('sha256').update(`${privateKey}:${role}`).digest('hex').slice(0, 32);
  return `subscriptions/${role}-${h}.json`;
}
const loadSub = async (role) => (blobConnected() ? readJSON(await subPath(role)) : null);
const saveSub = async (role, sub) => writeJSON(await subPath(role), sub);

// ---- Each phone's leaderboard total, backed up so a reinstall gets it back (api/count.js). ----
const countPath = (role) => `counts/${role}.json`;
async function loadCount(role) {
  const v = await readJSON(countPath(role));
  return v && Number.isInteger(v.count) ? v.count : 0;
}
const saveCount = (role, count) => writeJSON(countPath(role), { count });

module.exports = {
  names, saveNames, blobConnected, PICTURE_PATH, pictureUrl, checkPasscode, passcodeSet, savePasscode, passcodeMatches, vapidKeys,
  ROLES, loadSub, saveSub, loadCount, saveCount,
};
