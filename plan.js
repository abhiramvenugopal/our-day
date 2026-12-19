// The routine: single source for the tracker page and the calendar feeds.
// Edit here, then run `node build.js` (and publish) to update both phones.
globalThis.ROUTINE = (() => {
  // MODE decides what the subscribed calendars carry: 'bangalore' or 'native'.
  const MODE = 'bangalore';

  const WD = 'MO,TU,WE,TH,FR', ALL = 'SU,MO,TU,WE,TH,FR,SA';
  // [who, days, start, end, title, remind-minutes-before]   who: B = both, A = Abhiram, S = Shama
  const row = ([who, days, start, end, title, remind = 5]) => ({ who, days, start, end, title, remind });

  const bangalore = [
    ['B', WD, '07:00', '07:15', 'Wake up', 0],
    ['B', WD, '07:15', '08:15', 'Gym together', 10],
    ['B', WD, '08:15', '09:30', 'Breakfast + cook lunch & dinner'],
    ['A', WD, '09:30', '10:00', 'Wash morning dishes'],
    ['A', WD, '10:00', '10:15', 'Log in to work'],
    ['S', WD, '10:30', '10:45', 'Log in to work'],
    ['B', WD, '13:00', '13:45', 'Lunch together'],
    ['S', WD, '15:00', '16:30', 'Learning block (missed gym? go now)'],
    ['A', WD, '19:00', '19:15', 'Wrap up work'],
    ['A', 'WE', '19:15', '19:30', 'Order veg & milk top-up'],
    ['B', WD, '20:15', '20:45', 'Dinner together'],
    ['A', WD, '20:45', '21:00', 'Clean kitchen + dishes'],
    ['A', 'MO,WE,FR', '21:00', '23:00', 'Scaler LLD class', 10],
    ['A', 'TU,TH', '21:00', '22:30', 'AI learning'],
    ['S', WD, '23:30', '23:45', 'Log off work'],
    ['B', 'SU,MO,TU,WE,TH', '23:45', '23:59', 'Phones down, sleep by 12:15', 0],
    ['B', 'SA', '08:00', '09:00', 'Gym together', 10],
    ['B', 'SA', '09:30', '09:45', 'Start laundry'],
    ['B', 'SA', '09:45', '12:00', 'Clean the house'],
    ['B', 'SA', '12:00', '12:30', 'Plan meals + big grocery order'],
    ['B', 'SA', '15:00', '18:00', 'Job prep & applications'],
    ['B', 'SU', '10:00', '11:30', 'Cooking prep for the week'],
    ['B', 'SU', '15:00', '18:00', 'Learning block'],
    ['B', 'SU', '19:00', '19:20', 'Weekly review together', 10],
  ].map(row);

  const native = [
    ['B', ALL, '07:30', '08:15', 'Learning slot (before the house wakes)', 0],
    ['B', ALL, '09:00', '09:10', "Pick today's one big visit / outing"],
    ['A', WD, '10:00', '10:15', 'Log in to work'],
    ['S', WD, '10:30', '10:45', 'Log in to work'],
    ['B', ALL, '18:00', '18:30', '30-min walk or workout'],
    ['A', 'MO,WE,FR', '21:00', '23:00', 'Scaler class (or watch recording)', 10],
    ['B', 'SU', '19:00', '19:15', 'Weekly review together', 10],
    ['B', ALL, '23:45', '23:59', 'Phones down, sleep by 12:15', 0],
  ].map(row);

  const PLANS = { bangalore, native };
  const DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
  const id = (mode, e) => [mode, e.who, e.days, e.start, e.title].join(' ').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const mine = (e, p) => e.who === 'B' || e.who === p;

  function forDay(mode, person, date) {
    const d = DAYS[date.getDay()];
    return PLANS[mode].filter(e => mine(e, person) && e.days.split(',').includes(d))
      .sort((a, b) => a.start.localeCompare(b.start)).map(e => ({ ...e, id: id(mode, e) }));
  }

  // Bangalore = within RADIUS_KM of the city centre. Calibration knob: raise it if the outskirts read as "native".
  const BLR = [12.9716, 77.5946], RADIUS_KM = 40;
  function place(lat, lon) {
    const r = Math.PI / 180, [la, lo] = BLR;
    const km = 6371 * Math.acos(Math.min(1, Math.sin(lat * r) * Math.sin(la * r) + Math.cos(lat * r) * Math.cos(la * r) * Math.cos((lon - lo) * r)));
    return { km: Math.round(km), mode: km <= RADIUS_KM ? 'bangalore' : 'native' };
  }

  const pad = n => String(n).padStart(2, '0');
  const ymd = d => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
  const esc = s => s.replace(/[\\;,]/g, m => '\\' + m);

  // iCalendar feed for one person. Stable UIDs, so subscribed calendars update in place.
  function ics(mode, person, from = new Date()) {
    const name = { A: 'Abhiram', S: 'Shama' }[person] + ' routine';
    const now = new Date(), stamp = now.toISOString().replace(/[-:]|\.\d+/g, '');
    const out = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//routine//EN', 'CALSCALE:GREGORIAN',
      `X-WR-CALNAME:${name}`, 'X-WR-TIMEZONE:Asia/Kolkata', 'REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H',
      'BEGIN:VTIMEZONE', 'TZID:Asia/Kolkata', 'BEGIN:STANDARD', 'DTSTART:19700101T000000',
      'TZOFFSETFROM:+0530', 'TZOFFSETTO:+0530', 'TZNAME:IST', 'END:STANDARD', 'END:VTIMEZONE'];
    for (const e of PLANS[mode].filter(e => mine(e, person))) {
      const days = e.days.split(','), d = new Date(from.getFullYear(), from.getMonth(), from.getDate());
      while (!days.includes(DAYS[d.getDay()])) d.setDate(d.getDate() + 1); // first real occurrence
      const t = s => `${ymd(d)}T${s.replace(':', '')}00`;
      out.push('BEGIN:VEVENT', `UID:${id(mode, e)}@routine`, `DTSTAMP:${stamp}`,
        `DTSTART;TZID=Asia/Kolkata:${t(e.start)}`, `DTEND;TZID=Asia/Kolkata:${t(e.end)}`,
        `RRULE:FREQ=WEEKLY;BYDAY=${e.days}`, `SUMMARY:${esc(e.title)}`,
        'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(e.title)}`, `TRIGGER:-PT${e.remind}M`, 'END:VALARM',
        'END:VEVENT');
    }
    out.push('END:VCALENDAR');
    return out.join('\r\n') + '\r\n';
  }

  return { MODE, PLANS, forDay, ics, place };
})();
