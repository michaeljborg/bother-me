const crypto = require('crypto');
const webpush = require('web-push');
const { checkPasscode, loadSub, vapidKeys } = require('./_lib');

const MESSAGES = [
  'I require attention immediately.',
  'Hi. Hello. Hi.',
  'Stop what you are doing and text me.',
  'I am bored and it is your problem now.',
  'Look at your phone. Yes, you.',
];

// Each phone's subscription is saved by its app into Blob (api/subscribe.js). If there isn't one, it's read
// from an environment variable (the second name too, from before the rename). url is the page a tap opens.
const TARGETS = {
  owner:   { env: ['OWNER_SUBSCRIPTION', 'MY_SUBSCRIPTION'], url: '/' },
  partner: { env: ['PARTNER_SUBSCRIPTION', 'HER_SUBSCRIPTION'], url: '/' },
};

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).end();

  if (!await checkPasscode(req, res, 'bother')) return;

  const keys = await vapidKeys();
  if (!keys) return res.status(500).json({ error: 'connect a Blob store, or set the VAPID keys' });
  webpush.setVapidDetails('mailto:' + (process.env.CONTACT_EMAIL || 'you@example.com'), keys.publicKey, keys.privateKey);

  // Who gets this bother. The partner's page sends to "owner"; the owner's page sends to "partner".
  // Older pages send "him"/"her", or nothing (meaning the owner), so they keep working.
  const asked = req.body && req.body.to;
  const to = asked === 'partner' || asked === 'her' ? 'partner' : 'owner';
  const target = TARGETS[to];
  const envName = target.env.find((n) => process.env[n]) || target.env[0];
  // The sender's running total for the leaderboard. The server keeps nothing: it just passes the number
  // along in the push, and the receiving phone saves it. Older pages don't send one.
  const sent = req.body && req.body.count;
  const count = Number.isInteger(sent) && sent >= 0 && sent < 1e9 ? sent : undefined;

  let sub = await loadSub(to);
  let from = 'app';
  if (!sub) {
    const raw = process.env[envName];
    if (!raw) {
      console.log(`[bother] not set up: no saved subscription for ${to}, and ${envName} is empty`);
      return res.status(409).json({ error: 'not set up', to });
    }
    try {
      sub = JSON.parse(raw);
      from = envName;
    } catch {
      return res.status(500).json({ error: `${envName} is not valid JSON` });
    }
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
    console.log(`[bother] sent to=${to} sub=${from} id=${id} count=${count ?? '-'} apple=${r.statusCode} apns-id=${r.headers['apns-id'] || '-'} ms=${Date.now() - started}`);
    res.status(200).json({ ok: true, id });
  } catch (e) {
    // 404/410 means the subscription expired: that phone has to send a new code.
    console.error(`[bother] FAILED to=${to} sub=${from} id=${id} apple=${e.statusCode} body=${e.body || e.message} ms=${Date.now() - started}`);
    res.status(500).json({ error: 'push failed', status: e.statusCode });
  }
};
