// The Home Screen manifest for each person, served at /manifest-owner.json and /manifest-partner.json
// (see vercel.json). The page links the right one once the phone knows who it belongs to.
// Each app is named after the other person, so notifications read "from <them>".
// It opens /?role=..., so the installed app knows whose phone it is.
// iOS saves the name when the app is added, so changing names later only affects new installs.
const { names } = require('./_lib');

module.exports = async (req, res) => {
  const role = req.query.role === 'owner' ? 'owner' : 'partner';
  const n = await names();
  const name = role === 'owner' ? n.partner : n.owner;
  res.setHeader('Content-Type', 'application/manifest+json');
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=60');
  res.status(200).send(JSON.stringify({
    id: `/?role=${role}`,
    name,
    short_name: name,
    start_url: `/?role=${role}`,
    scope: '/',
    display: 'standalone',
    background_color: '#E9E3FF',
    theme_color: '#E9E3FF',
    icons: [{ src: '/icon.png', sizes: '512x512', type: 'image/png' }],
  }));
};
