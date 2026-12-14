// Shared by the API functions. Files starting with "_" aren't deployed as endpoints.
const crypto = require('crypto');

// The two people, set in Vercel. The owner deploys the app and uses /setup.html;
// the partner uses / (the main page).
function names() {
  return {
    owner: (process.env.OWNER_NAME || '').trim() || 'Person 1',
    partner: (process.env.PARTNER_NAME || '').trim() || 'Person 2',
  };
}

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

// ---- Each phone's push subscription, saved by the app itself into the Blob store. ----
// The store is public (for the picture), so the file name is derived from the VAPID private key:
// nobody can guess it. A subscription is useless without that key anyway.
const ROLES = ['owner', 'partner'];
function subPath(role) {
  const h = crypto.createHash('sha256').update(`${process.env.VAPID_PRIVATE_KEY}:${role}`).digest('hex').slice(0, 32);
  return `subscriptions/${role}-${h}.json`;
}
const blobReady = () => !!process.env.BLOB_READ_WRITE_TOKEN && !!process.env.VAPID_PRIVATE_KEY;

// Kept in memory for 30 s, so mashing the button doesn't read Blob on every press.
const cache = {};
async function loadSub(role) {
  if (!blobReady()) return null;
  const c = cache[role];
  if (c && Date.now() - c.at < 30000) return c.sub;
  let sub = null;
  try {
    const { head } = require('@vercel/blob');
    const b = await head(subPath(role));
    const r = await fetch(`${b.url}?v=${new Date(b.uploadedAt).getTime()}`);
    if (r.ok) sub = await r.json();
  } catch {} // not saved yet
  cache[role] = { sub, at: Date.now() };
  return sub;
}
async function saveSub(role, sub) {
  const { put } = require('@vercel/blob');
  await put(subPath(role), JSON.stringify(sub), {
    access: 'public', contentType: 'application/json', addRandomSuffix: false, allowOverwrite: true, cacheControlMaxAge: 60,
  });
  cache[role] = { sub, at: Date.now() };
}

module.exports = { names, checkPasscode, ROLES, blobReady, loadSub, saveSub };
