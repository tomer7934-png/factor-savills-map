// Listings storage on Vercel Blob.
// Every save writes a new immutable file data/listings-<timestamp>.json, so reads never hit a stale cache.
// The newest file is the current state. If no file exists yet, the static listings.json in the repo is the seed.
import { put, list, del } from '@vercel/blob';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

export const PASS_HASH = '79000448c0b6b1b242cf658746130185aa9b8471cf5e021f160b69b5d10dca8e';
export const checkPassword = p => createHash('sha256').update('factor-map-v1:' + String(p || '')).digest('hex') === PASS_HASH;

export const hasBlob = () => !!process.env.BLOB_READ_WRITE_TOKEN;

function seed() {
  const d = JSON.parse(readFileSync(path.join(process.cwd(), 'listings.json'), 'utf8'));
  return d.listings || [];
}

async function latestFiles() {
  const { blobs } = await list({ prefix: 'data/listings-', limit: 1000 });
  return blobs.sort((a, b) => (a.pathname < b.pathname ? 1 : -1));
}

export async function loadAll() {
  if (!hasBlob()) return seed();
  const files = await latestFiles();
  if (!files.length) return seed();
  const r = await fetch(files[0].url, { cache: 'no-store' });
  if (!r.ok) throw new Error('read failed ' + r.status);
  return (await r.json()).listings || [];
}

export async function saveAll(listings) {
  if (!hasBlob()) throw Object.assign(new Error('storage not connected'), { code: 'NO_BLOB' });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  await put(`data/listings-${stamp}.json`, JSON.stringify({ updated: new Date().toISOString(), listings }), {
    access: 'public', contentType: 'application/json', addRandomSuffix: true,
  });
  // keep the last 50 versions as history, drop older ones
  const files = await latestFiles();
  const old = files.slice(50).map(f => f.url);
  if (old.length) await del(old).catch(() => {});
}

export async function uploadPhoto(buf, contentType) {
  if (!hasBlob()) throw Object.assign(new Error('storage not connected'), { code: 'NO_BLOB' });
  const ext = contentType === 'image/png' ? 'png' : 'jpg';
  const b = await put(`photos/upload.${ext}`, buf, { access: 'public', contentType, addRandomSuffix: true });
  return b.url;
}

export function send(res, status, obj) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(obj));
}

export function fail(res, e) {
  if (e && e.code === 'NO_BLOB') return send(res, 503, { error: 'NO_BLOB', message: 'האחסון עוד לא מחובר לאתר' });
  console.error(e);
  return send(res, 500, { error: 'SERVER', message: String(e && e.message || e) });
}
