import { readFile } from 'node:fs/promises';

const template = await readFile(new URL('../proeftrainen/coordinator-template.txt', import.meta.url), 'utf8');

export function coordinatorPage(name) {
  const safeName = typeof name === 'string' ? name.trim().slice(0, 70) : '';
  const title = safeName ? 'Proeftrainlink maken voor ' + safeName + ' · SEV' : 'Proeftrainlink maken · SEV';
  const escapedTitle = title.replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);
  return template.replace('<title>Proeftrainlink maken · SEV</title>', [
    '<title>' + escapedTitle + '</title>',
    '<meta property="og:title" content="' + escapedTitle + '">',
    '<meta property="og:description" content="Maak een persoonlijke uitnodiging voor een proeftraining bij SEV.">',
    '<meta property="og:image" content="https://sev-voetbal.vercel.app/proeftrainen/beelden/sev.jpg">',
    '<meta property="og:type" content="website">',
  ].join('\n  '));
}

export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.status(200).send(coordinatorPage(req.query.naam));
}
