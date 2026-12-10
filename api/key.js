// Gives the page the public VAPID key so it can subscribe to push.
module.exports = (req, res) => {
  res.status(200).json({ key: process.env.VAPID_PUBLIC_KEY });
};
