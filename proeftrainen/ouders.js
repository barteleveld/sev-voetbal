import { decode, displayDate, ics, moment, place } from './afspraak.js';

const byId = (id) => document.getElementById(id);
const params = new URLSearchParams(location.hash.slice(1));
const preview = params.get('voorbeeld');
const personal = params.get('p');
let data = {};
if (params.has('p')) {
  try { data = decode(params.get('p')); } catch { byId('link-error').hidden = false; }
  // Keep the appointment in the address when a reader jumps to a section.
  document.addEventListener('click', (event) => {
    const anchor = event.target.closest('a[href^="#"]');
    if (!anchor || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const target = byId(anchor.getAttribute('href').slice(1));
    if (!target) return;
    event.preventDefault();
    target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
    target.scrollIntoView();
  });
}
window.addEventListener('hashchange', () => {
  const updated = new URLSearchParams(location.hash.slice(1));
  if (updated.get('p') !== personal || updated.get('voorbeeld') !== preview) location.reload();
});

function fact(label, value) {
  const row = document.createElement('div');
  const title = document.createElement('dt');
  const content = document.createElement('dd');
  title.textContent = label;
  content.textContent = value;
  row.append(title, content);
  return row;
}

const facts = byId('facts');
const meeting = place(data);
const details = [
  ['Datum', data.date && displayDate(data.date)],
  ['Trainingstijd', data.start && data.start + ' – ' + data.end + ' uur'],
  ['Meldplek', meeting],
  ['Ontvangst door', data.trainer],
  ['Groep of team', data.team],
  ['Locatie', 'Sportparkweg 4, Leidschendam'],
];
facts.replaceChildren(...details.filter(([, value]) => value).map(([label, value]) => fact(label, value)));
if (data.note) { byId('note').textContent = data.note; byId('note').hidden = false; }

const field = data.field?.toLowerCase();
const knownPin = data.venue === 'kantine' ? 'kantine' :
  data.venue === 'veld' && /^(?:[1-9]|10|11|3a)$/.test(field) ? 'veld-' + field : '';
if (meeting) {
  const caption = byId('map-caption');
  caption.textContent = 'Afgesproken meldplek: ' + meeting;
  caption.hidden = false;
}
if (knownPin) {
  document.querySelectorAll('.map-pin').forEach((pin) => {
    pin.classList.add(knownPin);
    pin.firstElementChild.textContent = 'Markering: ' + meeting;
    pin.hidden = false;
  });
}

const mapDialog = byId('map-dialog');
byId('close-map').addEventListener('click', () => mapDialog.close());
byId('enlarge').addEventListener('click', () => {
  mapDialog.showModal();
  const marker = mapDialog.querySelector('.map-pin:not([hidden])');
  marker?.scrollIntoView({ block: 'nearest', inline: 'center' });
});
if (data.contact) {
  const { phone, email } = data.contact;
  byId('whatsapp').href = 'https://wa.me/' + phone.slice(1);
  byId('call').href = 'tel:' + phone;
  byId('email').href = 'mailto:' + encodeURIComponent(email).replace('%40', '@');
  byId('contact-actions').hidden = false;
}

const calendar = byId('calendar');
let calendarUrl;
calendar.addEventListener('click', () => {
  URL.revokeObjectURL(calendarUrl);
  calendarUrl = URL.createObjectURL(new Blob([ics(data)], { type: 'text/calendar;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = calendarUrl;
  link.download = 'SEV-proeftraining.ics';
  link.click();
});

const kit = byId('kit-items');
kit.addEventListener('change', () => {
  byId('kit-progress').value = kit.querySelectorAll(':checked').length;
});

let current;
function refresh() {
  const state = moment(data);
  const after = preview === 'na' || (preview !== 'voor' && state.after);
  const stateKey = [after, state.started, state.days].join(':');
  if (stateKey === current) return;
  current = stateKey;
  const name = data.name;
  const contactName = data.contact?.name;
  byId('hero-label').textContent = after ? 'Bedankt voor het meetrainen' : 'Proeftrainen bij SEV';
  byId('welcome').textContent = after ? (name ? 'Bedankt dat ' + name + ' kwam meetrainen!' : 'Bedankt voor het meetrainen!') :
    (name ? name + ' komt meetrainen!' : 'Samen het veld op.');
  byId('welcome-text').textContent = after ? 'We hopen dat je kind het naar zijn zin heeft gehad bij SEV. Leuk dat jullie er waren!' :
    (name ? 'Leuk dat ' + name + ' bij SEV komt kennismaken. ' +
      (data.date ? 'Hier vind je jullie afspraak en lees je hoe je je voorbereidt.' : 'Hier lees je hoe je je voorbereidt.') +
      ' Voetbalervaring is niet nodig.' :
      'Komt je kind meetrainen bij SEV? Hier lees je wat je kunt verwachten en hoe je je voorbereidt. Voetbalervaring is niet nodig.');
  const action = byId('hero-action');
  action.href = after ? '#after' : '#afspraak';
  action.firstChild.textContent = after ? 'Bekijk de mogelijkheden ' : data.date ? 'Bekijk jullie afspraak ' : 'Bekijk de praktische info ';
  byId('appointment-title').textContent = data.date ? 'Jullie proeftraining' : 'Waar spreken we af?';
  byId('afspraak').hidden = Boolean(after);
  byId('before').hidden = Boolean(after);
  byId('after').hidden = !after;
  const countdown = byId('countdown');
  countdown.hidden = after || state.started || !data.date || state.days < 0;
  countdown.textContent = state.days === 0 ? 'Vandaag op het veld' : state.days === 1 ? 'Nog 1 dag' : 'Nog ' + state.days + ' dagen';
  calendar.hidden = !data.start || Boolean(after);
  byId('contact-title').textContent = after ? 'Nog een vraag?' : 'Vragen of verhinderd?';
  byId('contact-copy').textContent = contactName ?
    (after ? 'Neem gerust contact op met ' + contactName + ', jullie coördinator.' :
      contactName + ' is jullie coördinator. Stel gerust een vraag of laat het weten als je kind niet kan komen.') :
    'Reageer op de WhatsApp of mail waarmee je de proeftraining hebt afgesproken.';
}

refresh();
if (data.date && !preview) {
  setInterval(refresh, 1000);
  document.addEventListener('visibilitychange', refresh);
}
