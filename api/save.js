// Create or update a listing. Body: { listing }.
import { loadAll, saveAll, send, fail } from '../lib/store.js';

const FIELDS = ['title', 'address', 'area', 'floor', 'sqmNote', 'deal', 'condition', 'workstations', 'entry',
  'price', 'mgmt', 'parking', 'contact', 'notes'];

function slug(s) {
  const base = String(s || 'listing').toLowerCase().replace(/[^a-z0-9א-ת]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
  return (base || 'listing') + '-' + Math.random().toString(36).slice(2, 7);
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'method' });
  try {
    const inp = req.body?.listing || {};
    const lat = Number(inp.lat), lng = Number(inp.lng);
    if (!String(inp.title || '').trim()) return send(res, 400, { error: 'missing title', message: 'חסר שם לנכס' });
    if (!isFinite(lat) || !isFinite(lng)) return send(res, 400, { error: 'missing location', message: 'חסר מיקום' });

    const all = await loadAll();
    const idx = inp.id ? all.findIndex(l => l.id === inp.id) : -1;
    const prev = idx >= 0 ? all[idx] : {};
    const out = { ...prev };
    for (const k of FIELDS) if (k in inp) out[k] = String(inp[k] ?? '').trim().slice(0, 2000);
    out.sqm = inp.sqm === '' || inp.sqm == null ? null : Number(inp.sqm) || null;
    out.lat = lat; out.lng = lng;
    out.approx = !!inp.approx;
    out.exclusive = !!inp.exclusive;
    if (Array.isArray(inp.photos)) out.photos = inp.photos.filter(u => typeof u === 'string' && /^(https:\/\/|photos\/)/.test(u)).slice(0, 60);
    if (!['', 'direct', 'sublease', 'takeover'].includes(out.deal)) out.deal = '';
    if (idx < 0) {
      out.id = slug(out.title);
      out.group = out.id;
      out.added = new Date().toISOString().slice(0, 10);
      out.status = 'active';
      all.push(out);
    } else {
      out.updated = new Date().toISOString().slice(0, 10);
      all[idx] = out;
    }
    await saveAll(all);
    send(res, 200, { listing: out });
  } catch (e) { fail(res, e); }
}
