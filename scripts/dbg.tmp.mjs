import fs from 'node:fs';
import { parseProfile, matchMembers, verifyGroup } from './lib/kprofiles-profiles.mjs';
const cat = JSON.parse(fs.readFileSync(process.env.TEMP + '/catalog.backup.json'));
const cache = JSON.parse(fs.readFileSync('catalog/kprofiles-cache.json'));
for (const [name, f] of [['Zerobaseone', 'zerobaseone'], ['WEi', 'wei'], ['Xikers', 'xikers']]) {
  const gid = Object.keys(cat.artists).find((k) => cat.artists[k].n === name);
  const page = parseProfile(fs.readFileSync(process.env.TEMP + '/' + f + '.html', 'utf8'));
  const m = matchMembers(page, cat, gid);
  console.log(name, gid, 'cache:', JSON.stringify(cache[gid]).slice(0, 120));
  console.log('  matched', m.length, '/', page.members.length, 'verify', verifyGroup(page, cat, gid, m), 'catalog m:', (cat.artists[gid].m || []).length, 'd', cat.artists[gid].d);
}
