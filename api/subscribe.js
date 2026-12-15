// A phone's app calls this after turning on notifications, so its subscription is saved without anyone
// copying codes into Vercel. Needs the passcode. Body: { role: "owner" | "partner", subscription }.
const { checkPasscode, ROLES, blobConnected, saveSub } = require('./_lib');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).end();
  if (!await checkPasscode(req, res, 'subscribe')) return;
  if (!blobConnected()) return res.status(501).json({ error: 'no Blob store connected' });

  const { role, subscription: s } = req.body || {};
  const ok = ROLES.includes(role) && s && typeof s.endpoint === 'string' && /^https:\/\//.test(s.endpoint)
    && s.keys && typeof s.keys.p256dh === 'string' && typeof s.keys.auth === 'string'
    && JSON.stringify(s).length < 4000;
  if (!ok) return res.status(400).json({ error: 'not a valid subscription' });

  await saveSub(role, { endpoint: s.endpoint, expirationTime: s.expirationTime ?? null, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth } });
  console.log(`[subscribe] saved role=${role} host=${new URL(s.endpoint).host}`);
  res.status(200).json({ ok: true });
};
