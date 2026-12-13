// A phone's service worker calls this when a push arrives or a notification is tapped.
// It only writes a log line, so each send in api/bother.js can be matched to its arrival.
module.exports = (req, res) => {
  if (req.method !== 'POST') return res.status(405).end();
  const b = req.body || {};
  const clean = (v) => String(v || '-').replace(/[^\w-]/g, '').slice(0, 20) || '-';
  console.log(`[seen] ${clean(b.event)} to=${clean(b.to)} id=${clean(b.id)}`);
  res.status(204).end();
};
