// Remove a listing from the map. Body: { id, password }.
// The listing is archived (kept in storage, hidden from the map), so a mistake can be undone.
import { loadAll, saveAll, checkPassword, send, fail } from '../lib/store.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'method' });
  try {
    const { id, password } = req.body || {};
    if (!checkPassword(password)) return send(res, 403, { error: 'password', message: 'קוד שגוי' });
    const all = await loadAll();
    const l = all.find(x => x.id === id);
    if (!l) return send(res, 404, { error: 'not found', message: 'הנכס לא נמצא' });
    l.status = 'archived';
    l.archivedAt = new Date().toISOString();
    await saveAll(all);
    send(res, 200, { ok: true });
  } catch (e) { fail(res, e); }
}
