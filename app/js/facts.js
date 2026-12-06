// Curiosità sugli artisti seguiti: arrivano da fonti esterne (es. kprofiles), sempre con il link.
// Ogni curiosità: { id, artist, text, src: { name, url } }.

import { followedScope } from './events.js';

export function buildFacts({ catalog, followedIds, extra = [] }) {
  // Solo curiosità di fonti esterne (es. kprofiles), con il link. Quelle calcolate dai nostri dati
  // sono state tolte: con membri senza data di nascita potevano essere sbagliate
  // (es. "il più giovane" scelto tra i soli membri di cui si conosce la data).
  const { people, groups } = followedScope(catalog, followedIds);
  return extra
    .filter((f) => f.text && f.src?.url && (groups.has(f.artist) || people.has(f.artist)))
    .map((f) => ({ ...f, kind: 'text', weight: 1 }));
}

// una curiosità a caso, più probabile se "pesa" di più; evita quella mostrata l'ultima volta
export function pickFact(facts, lastId, random = Math.random) {
  const pool = facts.length > 1 ? facts.filter((f) => f.id !== lastId) : facts;
  const total = pool.reduce((s, f) => s + (f.weight || 1), 0);
  let r = random() * total;
  for (const f of pool) {
    r -= f.weight || 1;
    if (r < 0) return f;
  }
  return pool[pool.length - 1] || null;
}
