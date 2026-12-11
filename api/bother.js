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

  let sub;
  try {
    sub = JSON.parse(process.env.MY_SUBSCRIPTION);
  } catch {
    return res.status(500).json({ error: 'MY_SUBSCRIPTION is missing or not valid JSON' });
  }

  // A short id travels with the push, so the phone's "arrived" ping (api/seen.js)
  // can be matched to this send in the logs.
  const id = crypto.randomBytes(4).toString('hex');
  const body = MESSAGES[Math.floor(Math.random() * MESSAGES.length)];
  const started = Date.now();
  try {
    const r = await webpush.sendNotification(
      sub,
      JSON.stringify({ title: '🔔 You’re being bothered', body, id }),
      { urgency: 'high' } // ask Apple to deliver now, not when it's convenient for the battery
    );
    console.log(`[bother] sent id=${id} apple=${r.statusCode} apns-id=${r.headers['apns-id'] || '-'} ms=${Date.now() - started}`);
    res.status(200).json({ ok: true, id });
  } catch (e) {
    // 404/410 means the subscription expired: redo setup on your phone.
    console.error(`[bother] FAILED id=${id} apple=${e.statusCode} body=${e.body || e.message} ms=${Date.now() - started}`);
    res.status(500).json({ error: 'push failed', status: e.statusCode });
  }
};
