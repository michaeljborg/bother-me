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

module.exports = { names, checkPasscode };
