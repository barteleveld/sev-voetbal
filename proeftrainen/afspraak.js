export const address = 'Sportpark Kastelenring, Sportparkweg 4, Leidschendam';
export const zone = 'Europe/Amsterdam';
export const venues = {
  ingang: 'Ingang', kantine: 'SEV-kantine', panna: 'Pannaveldje', veld: 'Trainingsveld', anders: 'Eigen meldplek',
};

const amsterdam = new Intl.DateTimeFormat('sv-SE', {
  timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});

export const localTime = (instant) => amsterdam.format(instant).replace(' ', 'T');
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const nextDate = (date) => new Date(Date.parse(date + 'T12:00:00Z') + 86_400_000).toISOString().slice(0, 10);

function amsterdamInstant(date, time) {
  const requested = date + 'T' + time;
  const stamp = Date.parse(requested + ':00Z');
  // Amsterdam uses UTC+1 or UTC+2. Pick the first occurrence when clocks go back.
  return [2, 1].map((offset) => stamp - offset * 3_600_000)
    .find((instant) => localTime(instant).slice(0, 16) === requested);
}

const clean = (value, max) => typeof value === 'string' ? value.trim().slice(0, max) : '';

export function normalize(raw) {
  const source = raw ?? {};
  const data = Object.fromEntries(Object.entries({
    name: 45, team: 32, date: 10, start: 5, end: 5, trainer: 70,
    venue: 12, field: 4, custom: 100, note: 220,
  }).map(([key, max]) => [key, clean(source[key], max)]));
  if (data.date && (!datePattern.test(data.date) || !Number.isFinite(Date.parse(data.date)) ||
      new Date(data.date).toISOString().slice(0, 10) !== data.date)) {
    throw new Error('Vul een geldige datum in.');
  }
  if (data.start || data.end) {
    if (!data.date) throw new Error('Vul ook een datum in bij de trainingstijden.');
    if (!timePattern.test(data.start) || !timePattern.test(data.end)) throw new Error('Vul zowel de begin- als eindtijd in.');
    if (data.start >= data.end) throw new Error('De eindtijd moet na de begintijd liggen.');
    if (!amsterdamInstant(data.date, data.start) || !amsterdamInstant(data.date, data.end)) {
      throw new Error('Deze tijd valt tijdens de overgang naar zomertijd. Kies een andere tijd.');
    }
  }
  if (!Object.hasOwn(venues, data.venue)) data.venue = '';
  if (data.venue !== 'veld') data.field = '';
  if (data.venue !== 'anders') data.custom = '';
  if (data.venue === 'anders' && !data.custom) throw new Error('Vul de eigen meldplek in.');

  const name = clean(source.contact?.name, 70);
  const phone = clean(source.contact?.phone, 20);
  const email = clean(source.contact?.email, 120);
  if (name && /^\+[1-9]\d{7,14}$/.test(phone) &&
      /^[\w.!#$%&'*+/=?^\x60{|}~-]+@[\w.-]+\.[a-z]{2,}$/i.test(email)) {
    data.contact = { name, phone, email };
  }
  return Object.fromEntries(Object.entries(data).filter(([, value]) => value));
}

export function encode(data) {
  const bytes = new TextEncoder().encode(JSON.stringify({ v: 1, ...data }));
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

export function decode(token) {
  if (!/^[\w-]{1,7000}$/.test(token ?? '')) throw new Error('Ongeldige link');
  const bytes = Uint8Array.from(atob(token.replaceAll('-', '+').replaceAll('_', '/')), (char) => char.charCodeAt(0));
  const raw = JSON.parse(new TextDecoder().decode(bytes));
  if (raw?.v !== 1) throw new Error('Ongeldige link');
  return normalize(raw);
}

export function moment(data, now = Date.now()) {
  if (!data.date) return {};
  const start = amsterdamInstant(data.date, data.start ?? '00:00');
  const end = data.end ? amsterdamInstant(data.date, data.end) : amsterdamInstant(nextDate(data.date), '00:00');
  const days = Math.round((Date.parse(data.date) - Date.parse(localTime(now).slice(0, 10))) / 86_400_000);
  return { after: now >= end, days, start, end, started: now >= start && Boolean(data.start) };
}

export function displayDate(date) {
  return new Intl.DateTimeFormat('nl-NL', { dateStyle: 'full', timeZone: 'UTC' }).format(new Date(date + 'T12:00Z'));
}

export function place(data) {
  if (data.venue === 'anders') return data.custom;
  if (data.venue === 'veld' && data.field) return 'Veld ' + data.field.replace(/^veld\s+/i, '');
  return venues[data.venue];
}

export function ics(data, now = Date.now()) {
  const { start, end } = moment(data, now);
  const utc = (instant) => new Date(instant).toISOString().replaceAll(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const escape = (value) => value.replaceAll('\\', '\\\\').replaceAll(/\r?\n/g, '\\n').replaceAll(',', '\\,').replaceAll(';', '\\;');
  const fold = (line) => {
    const parts = [''];
    const encoder = new TextEncoder();
    for (const char of line) {
      const last = parts.length - 1;
      if (encoder.encode(parts[last] + char).length > 75) parts.push(' ' + char);
      else parts[last] += char;
    }
    return parts.join('\r\n');
  };
  const summary = 'Proeftraining bij SEV' + (data.name ? ' – ' + data.name : '');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//SEV//Proeftrainen//NL', 'BEGIN:VEVENT',
    'UID:' + crypto.randomUUID() + '@sev-voetbal.nl', 'DTSTAMP:' + utc(now), 'DTSTART:' + utc(start), 'DTEND:' + utc(end),
    'SUMMARY:' + escape(summary), 'LOCATION:' + escape(address),
    'DESCRIPTION:' + escape([place(data), data.trainer && 'Ontvangst: ' + data.trainer, data.note].filter(Boolean).join('\n')),
    'END:VEVENT', 'END:VCALENDAR', '',
  ].map(fold).join('\r\n');
}
