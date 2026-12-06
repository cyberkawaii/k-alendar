// Domande a Wikidata (il "database libero" di Wikipedia, dati CC0).
// Regole d'uso del servizio: https://www.mediawiki.org/wiki/Wikidata_Query_Service/User_Manual
// - un User-Agent che dica chi siamo;
// - poche richieste, una alla volta, con una pausa tra l'una e l'altra.

const ENDPOINT = 'https://query.wikidata.org/sparql';
const USER_AGENT = process.env.KALENDAR_UA || 'K-alendar/0.1 (K-pop calendar catalog builder; open source)';
const PAUSE_MS = 1200;

let last = 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function sparql(query, { retries = 4 } = {}) {
  for (let attempt = 0; ; attempt++) {
    const wait = last + PAUSE_MS - Date.now();
    if (wait > 0) await sleep(wait);
    last = Date.now();
    let res;
    try {
      res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'application/sparql-results+json',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({ query }),
        signal: AbortSignal.timeout(120_000),
      });
    } catch (err) {
      if (attempt >= retries) throw new Error(`Wikidata non risponde: ${err.message}`);
      await sleep(5000 * (attempt + 1));
      continue;
    }
    if (res.ok) {
      const json = await res.json();
      return json.results.bindings.map(flatten);
    }
    // 429 = troppe richieste, 5xx = problema loro: si riprova più tardi
    if ((res.status === 429 || res.status >= 500) && attempt < retries) {
      const after = Number(res.headers.get('retry-after')) || 10 * (attempt + 1);
      await sleep(after * 1000);
      continue;
    }
    throw new Error(`Wikidata ha risposto ${res.status}: ${(await res.text()).slice(0, 300)}`);
  }
}

// { a: {type:'uri', value:'http://www.wikidata.org/entity/Q1'} } -> { a: 'Q1' }
function flatten(row) {
  const out = {};
  for (const [k, v] of Object.entries(row)) {
    let val = v.value;
    if (v.type === 'uri' && val.startsWith('http://www.wikidata.org/entity/')) val = val.slice(31);
    out[k] = val;
    if (v['xml:lang']) out[`${k}Lang`] = v['xml:lang'];
  }
  return out;
}

export function chunks(list, size) {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

export const values = (ids) => ids.map((id) => `wd:${id}`).join(' ');
