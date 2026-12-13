const crypto = require('crypto');
const webpush = require('web-push');

// Constant-time compare (hash first so lengths always match).
function sameCode(a, b) {
  const h = (s) => crypto.createHash('sha256').update(String(s)).digest();
  return crypto.timingSafeEqual(h(a), h(b));
}

const MESSAGES = [
  'I require attention immediately.',
  'Hi. Hello. Hi.',
  'Stop what you are doing and text me.',
  'I am bored and it is your problem now.',
  'Look at your phone. Yes, you.',
];

// Each phone's subscription lives in its own environment variable.
// url is the page a tap on the notification opens on that phone.
const TARGETS = {
  him: { env: 'MY_SUBSCRIPTION', url: '/setup.html' }, // your phone, the "Alex" app
  her: { env: 'HER_SUBSCRIPTION', url: '/' },          // her phone, the button page
};

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).end();

  const expected = process.env.BOTHER_PASSCODE;
  if (!expected) return res.status(500).json({ error: 'BOTHER_PASSCODE is not set' });
  if (!sameCode(req.headers['x-passcode'] || '', expected)) {
    console.log('[bother] rejected: wrong passcode');
    return res.status(401).json({ error: 'wrong passcode' });
  }

  webpush.setVapidDetails(
    'mailto:' + (process.env.CONTACT_EMAIL || 'you@example.com'),
    process.env.VAPID_PUBLIC_KEY,
    process.env.VAPID_PRIVATE_KEY
  );

  // Who gets this bother. Her page sends to "him" (your phone); your page sends to "her".
  // No target means "him", so an older copy of her page keeps working.
  const to = (req.body && req.body.to) === 'her' ? 'her' : 'him';
  const target = TARGETS[to];
  // The sender's running total for the leaderboard. The server keeps nothing: it just passes the number
  // along in the push, and the receiving phone saves it. Older pages don't send one.
  const sent = req.body && req.body.count;
  const count = Number.isInteger(sent) && sent >= 0 && sent < 1e9 ? sent : undefined;

  const raw = process.env[target.env];
  if (!raw) {
    console.log(`[bother] not set up: ${target.env} is empty`);
    return res.status(409).json({ error: 'not set up', to });
  }
  let sub;
  try {
    sub = JSON.parse(raw);
  } catch {
    return res.status(500).json({ error: `${target.env} is not valid JSON` });
  }

  // A short id travels with the push, so the phone's "arrived" ping (api/seen.js)
  // can be matched to this send in the logs.
  const id = crypto.randomBytes(4).toString('hex');
  const body = MESSAGES[Math.floor(Math.random() * MESSAGES.length)];
  const started = Date.now();
  try {
    const r = await webpush.sendNotification(
      sub,
      JSON.stringify({ title: '🔔 You’re being bothered', body, id, to, url: target.url, count }),
      { urgency: 'high' } // ask Apple to deliver now, not when it's convenient for the battery
    );
    console.log(`[bother] sent to=${to} id=${id} count=${count ?? '-'} apple=${r.statusCode} apns-id=${r.headers['apns-id'] || '-'} ms=${Date.now() - started}`);
    res.status(200).json({ ok: true, id });
  } catch (e) {
    // 404/410 means the subscription expired: that phone has to send a new code.
    console.error(`[bother] FAILED to=${to} id=${id} apple=${e.statusCode} body=${e.body || e.message} ms=${Date.now() - started}`);
    res.status(500).json({ error: 'push failed', status: e.statusCode });
  }
};
