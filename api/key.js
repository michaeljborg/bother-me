// Gives the page the public push key so it can subscribe. Made on first use if it isn't set in Vercel.
const { vapidKeys } = require('./_lib');

module.exports = async (req, res) => {
  const keys = await vapidKeys();
  if (!keys) return res.status(500).json({ error: 'connect a Blob store, or set the VAPID keys' });
  res.status(200).json({ key: keys.publicKey });
};
