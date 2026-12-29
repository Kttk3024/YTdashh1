// Reads the owner's private calendar links and returns their events.
//
// The links are saved in the "planner" row of public.app_state. They are read
// here with the visitor's own sign-in, so the database rules decide who may see
// them: anyone but the owner gets an empty list. No link or key is kept in code.
import ICAL from 'ical.js';

const SUPABASE_URL = 'https://pofefakxixxqrlkusjtm.supabase.co';
const SUPABASE_KEY = 'sb_publishable_oaQpVGc1LxaCmoZGVA5Dag_i0jiKdeO';   // safe to publish
const DAY = 86400000;
const MAX_BYTES = 8 * 1024 * 1024;

export function allowed(link) {
  let u;
  try { u = new URL(String(link).trim().replace(/^webcals?:/i, 'https:')); } catch (e) { return null; }
  const ok = /(^|\.)icloud\.com$/.test(u.hostname) ||
    ['calendar.google.com', 'outlook.live.com', 'outlook.office365.com', 'outlook.office.com'].includes(u.hostname);
  return ok && u.protocol === 'https:' && !u.port && !u.username ? u.href : null;
}

async function download(link) {
  let url = allowed(link);
  for (let hop = 0; url && hop < 4; hop++) {
    const res = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(12000), headers: { 'User-Agent': 'calendar-reader', Accept: 'text/calendar' } });
    if (res.status >= 300 && res.status < 400) { url = allowed(new URL(res.headers.get('location') || '', url).href); continue; }
    if (!res.ok) throw new Error('The calendar link did not work (' + res.status + ').');
    if (+res.headers.get('content-length') > MAX_BYTES) throw new Error('That calendar is too big.');
    const text = await res.text();
    if (text.length > MAX_BYTES) throw new Error('That calendar is too big.');
    if (!/BEGIN:VCALENDAR/i.test(text.slice(0, 2000))) throw new Error('That link is not a calendar.');
    return text;
  }
  throw new Error('Use a calendar link from iCloud, Google or Outlook.');
}

// Times come out as UTC, or without a zone when the calendar gives none.
function stamp(t) {
  if (t.isDate) return t.toString().slice(0, 10);
  return !t.zone || t.zone === ICAL.Timezone.localTimezone ? t.toString().slice(0, 19) : t.toJSDate().toISOString();
}

export function readEvents(text, from, to) {
  const root = new ICAL.Component(ICAL.parse(text));
  root.getAllSubcomponents('vtimezone').forEach((z) => { try { ICAL.TimezoneService.register(z); } catch (e) {} });
  const groups = new Map();
  root.getAllSubcomponents('vevent').forEach((c, i) => {
    const uid = c.getFirstPropertyValue('uid') || 'event' + i;
    const g = groups.get(uid) || { main: null, changed: [] };
    if (c.hasProperty('recurrence-id')) g.changed.push(c); else g.main = c;
    groups.set(uid, g);
  });

  const out = [];
  const add = (event, start, end, id) => {
    if (out.length >= 6000 || String(event.component.getFirstPropertyValue('status')).toUpperCase() === 'CANCELLED') return;
    const s = start.toJSDate().getTime(), f = end ? end.toJSDate().getTime() : s;
    if (f < from || s > to) return;
    out.push({ id, title: event.summary || 'Busy', location: event.location || '', allDay: start.isDate, start: stamp(start), end: stamp(end || start) });
  };
  groups.forEach(({ main, changed }, uid) => {
    // One odd event must not hide all the others.
    try {
      if (!main) { changed.forEach((c, i) => { const e = new ICAL.Event(c); add(e, e.startDate, e.endDate, uid + '#' + i); }); return; }
      const event = new ICAL.Event(main, { exceptions: changed });
      if (!event.isRecurring()) { add(event, event.startDate, event.endDate, uid); return; }
      const each = event.iterator();
      for (let n = 0, next; n < 20000 && (next = each.next()); n++) {
        if (next.toJSDate().getTime() > to) break;
        const one = event.getOccurrenceDetails(next);
        add(one.item, one.startDate, one.endDate, uid + '@' + next.toString());
      }
    } catch (e) {}
  });
  return out;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  const auth = req.headers.authorization || '';
  if (req.method !== 'GET') return res.status(405).json({ error: 'Not allowed' });
  if (!/^Bearer [\w.-]+$/.test(auth)) return res.status(401).json({ error: 'Sign in first' });

  let rows;
  try {
    const r = await fetch(SUPABASE_URL + '/rest/v1/app_state?key=eq.planner&select=data', { headers: { apikey: SUPABASE_KEY, Authorization: auth }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) return res.status(r.status === 401 || r.status === 403 ? 401 : 502).json({ error: 'Could not check your sign-in' });
    rows = await r.json();
  } catch (e) { return res.status(502).json({ error: 'Could not reach the database' }); }

  const saved = rows && rows[0] && rows[0].data && rows[0].data['cos:feeds'];
  const feeds = (Array.isArray(saved) ? saved : []).filter(f => f && !f.del && f.url).slice(0, 10);
  const from = Date.now() - 62 * DAY, to = Date.now() + 370 * DAY;
  const results = await Promise.all(feeds.map(async (f) => {
    try { return { id: f.id, events: readEvents(await download(f.url), from, to) }; }
    catch (e) {
      const known = /^(The calendar link|That |Use a )/.test(e.message);
      return { id: f.id, error: known ? e.message : 'Could not read this calendar just now.' };
    }
  }));
  return res.status(200).json({ feeds: results });
}
