// The passcode, when it isn't set as BOTHER_PASSCODE in Vercel.
//   GET  { set }: whether there is one yet.
//   POST { code }: the first person to open the app chooses it. Refused once one exists.
const { blobConnected, passcodeSet, savePasscode, passcodeMatches } = require('./_lib');

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!process.env.BOTHER_PASSCODE && !blobConnected()) {
    return res.status(500).json({ error: 'connect a Blob store, or set BOTHER_PASSCODE' });
  }
  if (req.method === 'GET') return res.status(200).json({ set: await passcodeSet() });
  if (req.method !== 'POST') return res.status(405).end();

  const code = String((req.body && req.body.code) || '').trim();
  if (code.length < 4 || code.length > 100) return res.status(400).json({ error: 'use 4 to 100 characters' });
  if (await passcodeSet()) return res.status(409).json({ error: 'a passcode is already set' });
  await savePasscode(code);
  // If someone else chose one at the same moment, theirs may have won.
  if (!(await passcodeMatches(code))) return res.status(409).json({ error: 'a passcode is already set' });
  console.log('[passcode] chosen');
  res.status(200).json({ ok: true });
};
