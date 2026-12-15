// The picture under the button, kept in Vercel Blob as one file called "portrait".
//   GET    redirects to the picture, or 404 if none has been uploaded.
//   POST   uploads a new one (needs the passcode). Body: the image bytes; x-content-type: its type.
//   DELETE removes it (needs the passcode).
const { put, head, del } = require('@vercel/blob');
const { checkPasscode, blobConnected } = require('./_lib');

const PATH = 'portrait';
const TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/svg+xml'];
const MAX = 4 * 1024 * 1024; // Vercel Functions take request bodies up to 4.5 MB

async function readBody(req) {
  if (Buffer.isBuffer(req.body)) return req.body;
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > MAX) throw Object.assign(new Error('too big'), { tooBig: true });
    chunks.push(c);
  }
  return Buffer.concat(chunks);
}

module.exports = async (req, res) => {
  const configured = blobConnected();

  if (req.method === 'GET') {
    // Cached at Vercel's edge for a minute, so opening the app doesn't hit Blob every time.
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=60');
    if (!configured) return res.status(404).end();
    try {
      const b = await head(PATH);
      // The upload time in the URL means a new picture is never served from an old cache.
      res.setHeader('Location', `${b.url}?v=${new Date(b.uploadedAt).getTime()}`);
      return res.status(302).end();
    } catch {
      return res.status(404).end();
    }
  }

  if (req.method !== 'POST' && req.method !== 'DELETE') return res.status(405).end();
  if (!await checkPasscode(req, res, 'picture')) return;
  if (!configured) return res.status(501).json({ error: 'no Blob store connected' });

  if (req.method === 'DELETE') {
    await del(PATH).catch(() => {});
    console.log('[picture] removed');
    return res.status(204).end();
  }

  const type = String(req.headers['x-content-type'] || '').toLowerCase();
  if (!TYPES.includes(type)) return res.status(415).json({ error: 'not a supported image type' });
  let buf;
  try { buf = await readBody(req); } catch (e) {
    return res.status(e.tooBig ? 413 : 400).json({ error: e.tooBig ? 'image too big' : 'could not read upload' });
  }
  if (!buf.length) return res.status(400).json({ error: 'empty upload' });
  if (buf.length > MAX) return res.status(413).json({ error: 'image too big' });

  await put(PATH, buf, { access: 'public', contentType: type, addRandomSuffix: false, allowOverwrite: true });
  console.log(`[picture] uploaded type=${type} bytes=${buf.length}`);
  res.status(200).json({ ok: true });
};
