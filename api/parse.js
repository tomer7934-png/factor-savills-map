// Turn free text (a WhatsApp offer) into listing fields with AI, then find the address on the map.
// Body: { text }. Returns { draft }. Nothing is saved here; the user reviews the draft first.
import { getVercelOidcToken } from '@vercel/oidc';
import { send, fail } from '../lib/store.js';

const MODEL = 'anthropic/claude-haiku-5.5';

const PROMPT = `אתה עוזר למשרד תיווך משרדים בתל אביב. קיבלת הודעת היצע (בדרך כלל מוואטסאפ).
החזר JSON בלבד, בלי טקסט נוסף, עם השדות הבאים (מחרוזת ריקה אם המידע לא מופיע, אל תמציא):
{
 "title": "שם קצר לנכס: בניין + קומה, למשל 'מגדל ONE, קומה 31'",
 "address": "כתובת רחוב ועיר, כפי שאפשר לחפש במפה. אם מופיע רק שם בניין מוכר, כתוב את הכתובת שלו אם אתה בטוח, אחרת את שם הבניין והעיר",
 "area": "שכונה או אזור, למשל 'שרונה', 'הבורסה, רמת גן'",
 "floor": "קומה/קומות",
 "sqm": "מספר מ״ר כולל, ספרות בלבד",
 "sqmNote": "פירוט שטחים אם יש (חלוקה, מרפסת וכו')",
 "deal": "direct / sublease / takeover / ריק. sublease רק אם כתוב שכירות משנה או סאבלט, takeover אם מחפשים מישהו שייכנס בנעליהם",
 "condition": "מצב המשרד: מרוהט, פלאג אנד פליי, מעטפת וכו'",
 "workstations": "עמדות וחדרים",
 "entry": "מועד כניסה",
 "price": "מחיר שכירות כפי שנכתב, כולל ₪ ותנאים",
 "mgmt": "דמי ניהול",
 "parking": "חניות",
 "notes": "מידע חשוב נוסף בקצרה: מי מפנה, עד מתי החוזה, גמישות וכו'",
 "company": "שם החברה שמפנה, אם מופיע"
}`;

async function geocode(q) {
  if (!q) return null;
  const url = 'https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=il&accept-language=he&q=' + encodeURIComponent(q);
  const r = await fetch(url, { headers: { 'User-Agent': 'factor-savills-map/1.0 (internal office listings map)' } });
  if (!r.ok) return null;
  const j = await r.json();
  return j[0] ? { lat: Number(j[0].lat), lng: Number(j[0].lon), found: j[0].display_name } : null;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'method' });
  try {
    const text = String(req.body?.text || '').slice(0, 8000);
    if (text.trim().length < 5) return send(res, 400, { message: 'צריך להדביק את פרטי ההיצע' });

    let token = process.env.AI_GATEWAY_API_KEY;
    if (!token) { try { token = await getVercelOidcToken(); } catch { token = req.headers['x-vercel-oidc-token']; } }
    if (!token) return send(res, 503, { error: 'NO_AI', message: 'חיבור ה־AI לא זמין באתר' });

    const r = await fetch('https://ai-gateway.vercel.sh/v1/chat/completions', {
      method: 'POST',
      headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
      body: JSON.stringify({ model: MODEL, max_tokens: 1500, temperature: 0,
        messages: [{ role: 'system', content: PROMPT }, { role: 'user', content: text }] }),
    });
    if (!r.ok) {
      const t = await r.text();
      console.error('gateway', r.status, t.slice(0, 500));
      return send(res, 502, { error: 'AI', message: 'ה־AI לא הצליח לנתח (' + r.status + ')' });
    }
    const out = (await r.json()).choices?.[0]?.message?.content || '';
    const m = out.match(/\{[\s\S]*\}/);
    if (!m) return send(res, 502, { error: 'AI', message: 'לא הצלחתי לקרוא את תשובת ה־AI' });
    const d = JSON.parse(m[0]);
    if (d.company && !String(d.notes || '').includes(d.company)) d.notes = [d.company + '.', d.notes].filter(Boolean).join(' ');
    delete d.company;
    d.sqm = String(d.sqm || '').replace(/[^\d.]/g, '');

    const g = (await geocode(d.address)) || (await geocode([d.title, d.area].filter(Boolean).join(', ')));
    if (g) { d.lat = g.lat; d.lng = g.lng; d.found = g.found; d.approx = false; }
    else { d.lat = 32.0745; d.lng = 34.7915; d.approx = true; d.found = ''; }
    send(res, 200, { draft: d });
  } catch (e) { fail(res, e); }
}
