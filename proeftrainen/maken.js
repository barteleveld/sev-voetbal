import { displayDate, encode, normalize } from './afspraak.js';
import { makeCoordinator, openBeheer, openCoordinator } from './toegang.js';

const byId = (id) => document.getElementById(id);
const mode = document.body.dataset.mode;
const key = new URLSearchParams(location.hash.slice(1)).get('k');
window.addEventListener('hashchange', () => {
  if (new URLSearchParams(location.hash.slice(1)).get('k') !== key) location.reload();
});
const form = byId('builder-form');
const error = byId('form-error');
const link = byId('generated-link');
const result = byId('result');
const access = byId('access');
const copyStatus = byId('copy-status');
let coordinator;
let signingKey;

function url(path, fragment) {
  const address = new URL(path, location.origin);
  address.hash = fragment.toString();
  return address.href;
}

function copy(input, success) {
  return async () => {
    try {
      await navigator.clipboard.writeText(input.value);
      copyStatus.textContent = success;
    } catch {
      input.focus();
      input.select();
      copyStatus.textContent = 'De tekst is geselecteerd. Kopieer hem met je browser.';
    }
  };
}
byId('copy-link').addEventListener('click', copy(link, 'Link gekopieerd.'));

const value = (name) => form.elements.namedItem(name);
const preferences = ['teamChoice', 'teamCustom', 'venue', 'field'];
function remember() {
  if (!coordinator) return;
  const data = Object.fromEntries(preferences.map((name) => [name, value(name).value]));
  try { localStorage.setItem('sev-coordinator-' + coordinator.id, JSON.stringify(data)); } catch {}
}
function restore() {
  try {
    const data = JSON.parse(localStorage.getItem('sev-coordinator-' + coordinator.id) ?? '{}');
    for (const name of preferences) if (typeof data[name] === 'string') value(name).value = data[name];
  } catch {}
}
function syncFields() {
  const customTeam = value('teamChoice').value === 'anders';
  const venue = value('venue').value;
  byId('team-extra').hidden = !customTeam;
  value('teamCustom').required = customTeam;
  byId('field-extra').hidden = venue !== 'veld';
  byId('venue-extra').hidden = venue !== 'anders';
  value('custom').required = venue === 'anders';
  const timed = Boolean(value('start').value || value('end').value);
  value('date').required = timed;
  value('start').required = timed;
  value('end').required = timed;
}

if (mode === 'coordinator') {
  let automaticEnd = '';
  value('start').addEventListener('input', () => {
    const start = value('start').value;
    const end = value('end');
    if (end.value && end.value !== automaticEnd) return;
    const match = /^(\d{2}):(\d{2})$/.exec(start);
    if (!match || Number(match[1]) >= 23) {
      if (end.value === automaticEnd) end.value = '';
      automaticEnd = '';
      return;
    }
    automaticEnd = String(Number(match[1]) + 1).padStart(2, '0') + ':' + match[2];
    end.value = automaticEnd;
  });
  byId('copy-message').addEventListener('click', copy(byId('message'), 'Bericht gekopieerd.'));
  form.addEventListener('input', syncFields);
  form.addEventListener('change', remember);
}
form.addEventListener('input', () => {
  result.hidden = true;
  error.hidden = true;
  copyStatus.textContent = '';
  if (mode === 'coordinator') byId('output-copy').hidden = false;
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  error.hidden = true;
  const button = event.submitter ?? form.querySelector('button[type="submit"]');
  button.disabled = true;
  try {
    const fields = Object.fromEntries(new FormData(form));
    if (mode === 'beheer') {
      const token = await makeCoordinator(fields, signingKey);
      const coordinatorUrl = new URL('/proeftrainen/coordinator', location.origin);
      coordinatorUrl.searchParams.set('naam', fields.name.trim());
      coordinatorUrl.hash = new URLSearchParams({ k: token }).toString();
      link.value = coordinatorUrl.href;
    } else {
      const { teamChoice, teamCustom, ...appointment } = fields;
      const data = normalize({ ...appointment, team: teamChoice === 'anders' ? teamCustom : teamChoice, contact: coordinator.profile });
      const parentParams = new URLSearchParams({ p: encode(data) });
      link.value = url('/proeftrainen', parentParams);
      for (const [id, phase] of [['preview-before', 'voor'], ['preview-after', 'na']]) {
        parentParams.set('voorbeeld', phase);
        byId(id).href = url('/proeftrainen', parentParams);
      }
      const greeting = 'Leuk dat ' + (data.name || 'je kind') + ' komt meetrainen bij SEV!';
      const appointmentText = [data.date && displayDate(data.date), data.start && data.start + '–' + data.end + ' uur'].filter(Boolean).join(' van ');
      const message = [greeting, appointmentText && 'De proeftraining is op ' + appointmentText + '.', 'Hier vind je de informatie voor jullie proeftraining:', link.value].filter(Boolean).join('\n\n');
      byId('message').value = message;
      byId('share-whatsapp').href = 'https://wa.me/?text=' + encodeURIComponent(message);
      byId('output-copy').hidden = true;
      remember();
    }
    byId('open-link').href = link.value;
    result.hidden = false;
    byId('copy-link').focus();
  } catch (issue) {
    error.textContent = issue.message || 'Maken is niet gelukt. Probeer het nog een keer.';
    error.hidden = false;
  } finally {
    button.disabled = false;
  }
});

async function openWorkspace() {
  if (!key) {
    access.textContent = 'Open het scherm met je geheime link.';
    return;
  }
  if (!crypto.subtle) {
    access.textContent = 'Open de beheer- of coördinatorlink via HTTPS.';
    return;
  }
  try {
    if (mode === 'coordinator') {
      coordinator = await openCoordinator(key);
      byId('coordinator-name').textContent = coordinator.profile.name;
      byId('coordinator-welcome').hidden = false;
      restore();
      syncFields();
    } else {
      signingKey = await openBeheer(key);
    }
    access.hidden = true;
    byId('workspace').hidden = false;
  } catch (issue) {
    access.textContent = issue.message;
  }
}
openWorkspace();
