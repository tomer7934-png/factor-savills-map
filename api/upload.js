// Upload one photo. Body: { dataUrl: "data:image/jpeg;base64,..." } (the browser shrinks photos before sending).
import { uploadPhoto, send, fail } from '../lib/store.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'method' });
  try {
    const m = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(req.body?.dataUrl || '');
    if (!m) return send(res, 400, { error: 'bad image' });
    const buf = Buffer.from(m[2], 'base64');
    if (buf.length > 4 * 1024 * 1024) return send(res, 413, { error: 'too big' });
    send(res, 200, { url: await uploadPhoto(buf, m[1]) });
  } catch (e) { fail(res, e); }
}
