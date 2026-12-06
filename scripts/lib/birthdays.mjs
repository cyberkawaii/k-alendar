// Date di nascita mancanti su Wikidata: si cercano in altre fonti libere, sempre collegate
// alla persona giusta tramite il suo codice (mai tramite il nome):
// - la voce di Wikipedia (inglese o coreana) collegata a quella persona su Wikidata (testi CC BY-SA);
// - la scheda MusicBrainz collegata a quella persona su Wikidata (dati CC0).
// Una data si usa solo se Wikidata non ce l'ha, o ce l'ha meno precisa e compatibile.

import { compatible } from './catalog-build.mjs';

const TEMPLATE =
  /\{\{\s*(birth[ _]date[ _]and[ _]age|birth[ _]date|bda|dob|출생일과[ _]나이|출생일|생년월일과[ _]나이|생년월일)\s*\|([^{}]*)\}\}/i;

// "{{birth date and age|2000|3|20|df=y}}" -> "2000-03-20"
export function parseBirthTemplate(wikitext = '') {
  const m = TEMPLATE.exec(wikitext);
  if (!m) return null;
  const nums = m[2]
    .split('|')
    .map((x) => x.trim())
    .filter((x) => x && !x.includes('='))
    .slice(0, 3);
  if (!nums.length || !nums.every((x) => /^\d{1,4}$/.test(x))) return null;
  const [y, mo, d] = nums.map(Number);
  if (y < 1900 || y > new Date().getFullYear()) return null;
  if (!mo) return String(y);
  if (mo < 1 || mo > 12) return null;
  const mm = String(mo).padStart(2, '0');
  if (!d) return `${y}-${mm}`;
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCMonth() !== mo - 1) return null; // es. 31 febbraio
  return `${y}-${mm}-${String(d).padStart(2, '0')}`;
}

// La nuova data si usa solo se è più precisa e non contraddice quella che c'è già.
export function better(current, found) {
  if (!found) return null;
  if (!current) return found;
  if (found.length > current.length && compatible(current, found)) return found;
  return null;
}

const UA = process.env.KALENDAR_UA || 'K-alendar/0.1 (K-pop calendar catalog builder; open source)';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJson(url) {
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(60_000) });
      if (res.ok) return await res.json();
      if (res.status === 404) return null;
    } catch {
      /* riprova */
    }
    await sleep(3000 * (i + 1));
  }
  return null;
}

// titles: { Qid: 'Titolo voce' } -> { Qid: wikitext }
export async function fetchWikitexts(site, titles) {
  const out = {};
  const entries = Object.entries(titles);
  for (let i = 0; i < entries.length; i += 40) {
    const part = entries.slice(i, i + 40);
    const byTitle = new Map(part.map(([id, t]) => [t, id]));
    const url = `https://${site}/w/api.php?action=query&prop=revisions&rvprop=content&rvslots=main&format=json&formatversion=2&redirects=1&titles=${encodeURIComponent(part.map(([, t]) => t).join('|'))}`;
    const json = await getJson(url);
    const redirects = new Map((json?.query?.redirects || []).map((r) => [r.to, r.from]));
    const normalized = new Map((json?.query?.normalized || []).map((r) => [r.to, r.from]));
    for (const page of json?.query?.pages || []) {
      let title = page.title;
      title = redirects.get(title) || title;
      title = normalized.get(title) || title;
      const id = byTitle.get(title);
      const text = page.revisions?.[0]?.slots?.main?.content;
      if (id && text) out[id] = text;
    }
    await sleep(500);
  }
  return out;
}

export async function musicbrainzBirth(mbid) {
  const json = await getJson(`https://musicbrainz.org/ws/2/artist/${mbid}?fmt=json`);
  await sleep(1100); // MusicBrainz: al massimo una richiesta al secondo
  if (!json || json.type !== 'Person') return null;
  const begin = json['life-span']?.begin;
  return /^\d{4}(-\d{2}(-\d{2})?)?$/.test(begin || '') ? begin : null;
}
