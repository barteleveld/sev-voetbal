import { verificationKey } from './verify-key.js';

const algorithm = { name: 'ECDSA', namedCurve: 'P-256' };
const signatureAlgorithm = { name: 'ECDSA', hash: 'SHA-256' };
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const challenge = encoder.encode('SEV proeftrainen: beheer');

const pack = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)))
  .replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
const unpack = (text) => Uint8Array.from(
  atob(text.replaceAll('-', '+').replaceAll('_', '/')), (char) => char.charCodeAt(0),
);
const readVerifier = () => crypto.subtle.importKey('spki', unpack(verificationKey), algorithm, false, ['verify']);

export async function openBeheer(key) {
  const invalid = 'Deze beheerlink is niet geldig.';
  if (!/^[\w-]{1,400}$/.test(key)) throw new Error(invalid);
  try {
    const signingKey = await crypto.subtle.importKey('pkcs8', unpack(key), algorithm, false, ['sign']);
    const proof = await crypto.subtle.sign(signatureAlgorithm, signingKey, challenge);
    if (await crypto.subtle.verify(signatureAlgorithm, await readVerifier(), proof, challenge)) return signingKey;
  } catch {
    throw new Error(invalid);
  }
  throw new Error(invalid);
}

function contact(value) {
  const name = typeof value?.name === 'string' ? value.name.trim() : '';
  let phone = typeof value?.phone === 'string' ? value.phone.replace(/[\s()-]/g, '') : '';
  const email = typeof value?.email === 'string' ? value.email.trim() : '';
  if (/^06\d{8}$/.test(phone)) phone = '+31' + phone.slice(1);
  if (phone.startsWith('00')) phone = '+' + phone.slice(2);
  if (!name || name.length > 70 || !/^\+[1-9]\d{7,14}$/.test(phone) ||
      email.length > 120 || !/^[\w.!#$%&'*+/=?^\x60{|}~-]+@[\w.-]+\.[a-z]{2,}$/i.test(email)) return null;
  return { name, phone, email };
}

export async function makeCoordinator(details, signingKey) {
  const profile = contact(details);
  if (!profile) throw new Error('Vul een naam, een mobiel nummer en een geldig e-mailadres in.');
  const payload = pack(encoder.encode(JSON.stringify({ profile, id: crypto.randomUUID() })));
  const signature = await crypto.subtle.sign(signatureAlgorithm, signingKey, encoder.encode(payload));
  return payload + '.' + pack(signature);
}

export async function openCoordinator(token) {
  const invalid = 'Deze coördinatorlink is niet geldig. Vraag de beheerder om de juiste link.';
  if (!/^[\w-]{1,1800}\.[\w-]{86}$/.test(token)) throw new Error(invalid);
  const [payload, signature] = token.split('.');
  try {
    const valid = await crypto.subtle.verify(signatureAlgorithm, await readVerifier(), unpack(signature), encoder.encode(payload));
    if (valid) {
      const { profile, id } = JSON.parse(decoder.decode(unpack(payload)));
      const verifiedContact = contact(profile);
      if (verifiedContact && typeof id === 'string') return { profile: verifiedContact, id };
    }
  } catch {
    throw new Error(invalid);
  }
  throw new Error(invalid);
}
