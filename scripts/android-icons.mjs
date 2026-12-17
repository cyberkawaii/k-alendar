// Crea le icone dell'app Android da app/icon.svg. Uso: node scripts/android-icons.mjs
import sharp from 'sharp';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const ROOT = new URL('../', import.meta.url);
const svg = await readFile(new URL('app/icon.svg', ROOT), 'utf8');
// primo piano dell'icona adattiva: solo il disegno, senza lo sfondo viola (lo mette Android) e più piccolo
const fg = svg.replace(/<rect width="512" height="512"[^>]*\/>/, '').replace('viewBox="0 0 512 512"', 'viewBox="-136 -136 784 784"');
const sizes = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
for (const [d, s] of Object.entries(sizes)) {
  const dir = new URL(`android/app/src/main/res/mipmap-${d}/`, ROOT);
  await sharp(Buffer.from(svg)).resize(s, s).png().toFile(fileURLToPath(new URL('ic_launcher.png', dir)));
  await sharp(Buffer.from(svg.replace('rx="112"', 'rx="256"'))).resize(s, s).png().toFile(fileURLToPath(new URL('ic_launcher_round.png', dir)));
  const f = Math.round(s * 2.25);
  await sharp(Buffer.from(fg)).resize(f, f).png().toFile(fileURLToPath(new URL('ic_launcher_foreground.png', dir)));
}
console.log('Icone Android create.');

// schermata d'avvio: l'icona al centro su sfondo nero (come il tema scuro dell'app)
import { readdir } from 'node:fs/promises';
const res = new URL('android/app/src/main/res/', ROOT);
for (const d of await readdir(res)) {
  if (!d.startsWith('drawable')) continue;
  const file = new URL(`${d}/splash.png`, res);
  let meta;
  try {
    meta = await sharp(fileURLToPath(file)).metadata();
  } catch {
    continue;
  }
  const s = Math.round(Math.min(meta.width, meta.height) * 0.3);
  const icon = await sharp(Buffer.from(svg)).resize(s, s).png().toBuffer();
  const out = await sharp({ create: { width: meta.width, height: meta.height, channels: 4, background: '#000000' } })
    .composite([{ input: icon, gravity: 'centre' }])
    .png()
    .toBuffer();
  await sharp(out).toFile(fileURLToPath(file));
}
console.log('Schermate d’avvio create.');

// icone PNG per il sito e per iPhone ("Aggiungi alla schermata Home": iOS ignora gli SVG e vuole angoli pieni)
const fullBleed = svg.replace('rx="112"', 'rx="0"');
await sharp(Buffer.from(fullBleed)).resize(180, 180).png().toFile(fileURLToPath(new URL('app/apple-touch-icon.png', ROOT)));
await sharp(Buffer.from(svg)).resize(192, 192).png().toFile(fileURLToPath(new URL('app/icon-192.png', ROOT)));
await sharp(Buffer.from(svg)).resize(512, 512).png().toFile(fileURLToPath(new URL('app/icon-512.png', ROOT)));
console.log('Icone sito e iPhone create.');
