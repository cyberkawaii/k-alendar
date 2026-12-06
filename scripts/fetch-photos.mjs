// Foto di gruppi e persone da Wikimedia Commons: solo foto con licenza libera
// (CC0, pubblico dominio, CC BY, CC BY-SA), sempre con autore e licenza indicati nell'app.
// Le miniature vengono copiate sul nostro sito (cartella app/img), così i telefoni di chi
// usa l'app non contattano altri siti: nessuno vede chi guarda cosa.
// Uso:  node scripts/fetch-photos.mjs   (dopo build-catalog.mjs)

import { readFile, writeFile, mkdir, readdir, unlink } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { isFreeLicense, cleanArtist, photoName } from './lib/commons.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const CATALOG = `${root}app/data/catalog.json`;
const PHOTOS = `${root}app/data/photos.json`;
const IMG = `${root}app/img/`;
const UA = process.env.KALENDAR_UA || 'K-alendar/0.1 (K-pop calendar catalog builder; open source)';
const WIDTH = 250; // una delle misure standard di Wikimedia
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJson(url) {
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(60_000) });
      if (res.ok) return await res.json();
    } catch {
      /* riprova */
    }
    await sleep(3000 * (i + 1));
  }
  throw new Error(`Commons non risponde: ${url.slice(0, 120)}`);
}

// Miniatura quadrata 240x240 in WebP: leggera (pochi KB) e ritagliata dove c'è il soggetto.
async function shrink(buffer, path) {
  await sharp(buffer).rotate().resize(240, 240, { fit: 'cover', position: sharp.strategy.attention }).webp({ quality: 72 }).toFile(path);
}

async function download(url, path) {
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(60_000) });
      if (res.ok) {
        await shrink(Buffer.from(await res.arrayBuffer()), path);
        return true;
      }
      if (res.status === 404) return false;
      if (res.status === 429) await sleep(10_000);
    } catch {
      /* riprova */
    }
    await sleep(2000 * (i + 1));
  }
  return false;
}

async function main() {
  const catalog = JSON.parse(await readFile(CATALOG, 'utf8'));
  let previous = {};
  try {
    previous = JSON.parse(await readFile(PHOTOS, 'utf8')).photos || {};
  } catch {
    /* prima volta */
  }
  await mkdir(IMG, { recursive: true });

  const wanted = {}; // Qid -> nome del file su Commons
  for (const table of [catalog.artists, catalog.people]) {
    for (const [id, x] of Object.entries(table)) if (x.img) wanted[id] = x.img;
  }

  const photos = {};
  const todo = [];
  for (const [id, file] of Object.entries(wanted)) {
    const old = previous[id];
    if (old && old.file === file && old.f.endsWith('.webp') && existsSync(IMG + old.f)) photos[id] = old; // già pronta
    else if (old && old.file === file && existsSync(IMG + old.f)) {
      // versione vecchia (non WebP): si rimpicciolisce senza riscaricarla
      const f = `${id}.webp`;
      await shrink(await readFile(IMG + old.f), IMG + f);
      photos[id] = { ...old, f };
    }
    else todo.push([id, file]);
  }
  console.log(`Foto: ${Object.keys(wanted).length} in catalogo, ${todo.length} da scaricare`);

  let skipped = 0;
  for (let i = 0; i < todo.length; i += 50) {
    const part = todo.slice(i, i + 50);
    const titles = part.map(([, f]) => `File:${f}`).join('|');
    const url = `https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=${WIDTH}&iiextmetadatafilter=Artist|LicenseShortName|LicenseUrl&titles=${encodeURIComponent(titles)}`;
    const json = await getJson(url);
    const norm = new Map((json.query?.normalized || []).map((n) => [n.to, n.from]));
    const pages = new Map((json.query?.pages || []).map((p) => [norm.get(p.title) || p.title, p]));
    for (const [id, file] of part) {
      const info = pages.get(`File:${file}`)?.imageinfo?.[0];
      const meta = info?.extmetadata || {};
      const license = meta.LicenseShortName?.value || '';
      if (!info?.thumburl || !isFreeLicense(license)) {
        skipped++;
        continue;
      }
      const name = photoName(id, info.thumburl);
      if (!(await download(info.thumburl, IMG + name))) {
        skipped++;
        continue;
      }
      photos[id] = {
        file,
        f: name,
        by: cleanArtist(meta.Artist?.value) || 'Wikimedia Commons',
        lic: license,
        licUrl: meta.LicenseUrl?.value || null,
      };
      await sleep(150);
    }
    process.stdout.write(`\r   ${Math.min(i + 50, todo.length)}/${todo.length}`);
  }
  if (todo.length) process.stdout.write('\n');

  // foto non più usate: cancellate
  const keep = new Set(Object.values(photos).map((p) => p.f));
  for (const f of await readdir(IMG)) if (!keep.has(f)) await unlink(IMG + f);

  await writeFile(PHOTOS, JSON.stringify({ generated: new Date().toISOString(), source: 'Wikimedia Commons', photos }));
  console.log(`Fatto: ${Object.keys(photos).length} foto, ${skipped} saltate (licenza non libera o non scaricabili).`);
}

main().catch((err) => {
  console.error(`ERRORE: ${err.message}`);
  process.exit(1);
});
