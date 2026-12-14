// The Home Screen manifest for /setup.html (the owner's app), served at /manifest-setup.json (see vercel.json).
// The app is named after the partner, so on the owner's phone notifications read "from <partner>".
// iOS saves the name when the app is added, so changing the partner's name only affects new installs.
const { names } = require('./_lib');

module.exports = async (req, res) => {
  const { partner } = await names();
  res.setHeader('Content-Type', 'application/manifest+json');
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=60');
  res.status(200).send(JSON.stringify({
    id: '/setup.html',
    name: partner,
    short_name: partner,
    start_url: '/setup.html',
    scope: '/',
    display: 'standalone',
    background_color: '#E9E3FF',
    theme_color: '#E9E3FF',
    icons: [{ src: '/icon.png', sizes: '512x512', type: 'image/png' }],
  }));
};
