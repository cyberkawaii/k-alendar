// Note di una versione su GitHub, prese da app/changelog.json (italiano e inglese).
// Uso: node scripts/release-notes.mjs <versione dell'app> <file APK> [versione dell'APK precedente]
// Mette le novità di tutte le versioni uscite dopo l'APK precedente, le istruzioni per installare
// e la riga nascosta "app-version: x.y.z" che l'app usa per l'avviso di aggiornamento.
import { readFileSync } from 'node:fs';
import { newerVersion } from '../app/js/core.js';

export function releaseNotes(log, version, apk, previous) {
  const list = log.versions.filter((x) => !newerVersion(x.v, version) && (!previous || newerVersion(x.v, previous)));
  const shown = list.length ? list : log.versions.filter((x) => x.v === version);
  const block = (lang, head) =>
    [`## ${head}`, '', ...shown.flatMap((x) => [`### ${x.v} · ${x.date}`, '', ...x[lang].map((l) => `- ${l}`), ''])].join('\n');
  return [
    block('it', 'Novità'),
    block('en', "What's new"),
    '---',
    '',
    `**Come installare** · Dal telefono Android tocca **${apk}** qui sotto per scaricarlo, poi aprilo: si installa sopra la versione di prima e tiene le tue scelte. La prima volta il telefono chiede il permesso di installare app da questa fonte.`,
    '',
    `**How to install** · On your Android phone tap **${apk}** below to download it, then open it: it installs over the previous version and keeps your choices. The first time, your phone asks for permission to install apps from this source.`,
    '',
    'iPhone e computer: usa il sito · iPhone and computers: use the website → https://cyberkawaii.github.io/k-alendar/',
    '',
    `<!-- app-version: ${version} -->`,
    '',
  ].join('\n');
}

if (process.argv[1]?.endsWith('release-notes.mjs')) {
  const [version, apk, previous] = process.argv.slice(2);
  const log = JSON.parse(readFileSync(new URL('../app/changelog.json', import.meta.url), 'utf8'));
  process.stdout.write(releaseNotes(log, version, apk, previous || null));
}
