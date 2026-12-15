// Leaderboard totals, backed up from each phone so a reinstalled app gets its total back.
//   GET  gives both: { owner, partner }.
//   POST { role, count } saves one phone's total. A lower total than the saved one is ignored,
//        so a fresh install can't wipe the backup before it has read it.
// Both need the passcode.
const { checkPasscode, blobConnected, ROLES, loadCount, saveCount } = require('./_lib');

module.exports = async (req, res) => {
  if (!await checkPasscode(req, res, 'count')) return;
  if (!blobConnected()) return res.status(501).json({ error: 'no Blob store connected' });
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'GET') {
    const [owner, partner] = await Promise.all(ROLES.map(loadCount));
    return res.status(200).json({ owner, partner });
  }
  if (req.method !== 'POST') return res.status(405).end();

  const role = req.body && req.body.role, count = req.body && req.body.count;
  if (!ROLES.includes(role) || !Number.isInteger(count) || count < 0 || count > 1e9) {
    return res.status(400).json({ error: 'needs a role and a count' });
  }
  const saved = await loadCount(role);
  if (count > saved) {
    await saveCount(role, count);
    console.log(`[count] ${role} ${saved} -> ${count}`);
  }
  res.status(200).json({ count: Math.max(count, saved) });
};
