// The two names.
//   GET  gives them to both pages.
//   POST saves new ones from the owner's app (needs the passcode). Body: { owner, partner }.
const { names, saveNames, blobConnected, checkPasscode } = require('./_lib');

// A first name: trimmed, no control characters, at most 30 characters.
const clean = (v) => String(v || '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 30);

module.exports = async (req, res) => {
  if (req.method === 'GET') {
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=60');
    return res.status(200).json(await names());
  }
  if (req.method !== 'POST') return res.status(405).end();
  if (!await checkPasscode(req, res, 'config')) return;
  if (!blobConnected()) return res.status(501).json({ error: 'no Blob store connected' });

  const owner = clean(req.body && req.body.owner), partner = clean(req.body && req.body.partner);
  if (!owner || !partner) return res.status(400).json({ error: 'both names are needed' });
  await saveNames({ owner, partner });
  console.log('[config] names saved');
  res.status(200).json({ owner, partner });
};
