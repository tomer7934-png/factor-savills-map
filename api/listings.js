import { loadAll, hasBlob, send, fail } from '../lib/store.js';

export default async function handler(req, res) {
  try {
    const all = await loadAll();
    send(res, 200, { listings: all.filter(l => l.status !== 'archived'), editable: hasBlob() });
  } catch (e) { fail(res, e); }
}
