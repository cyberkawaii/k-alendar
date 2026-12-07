// Testi di un evento (titolo e riga sotto). Servono all'app e al robot che prepara i calendari
// in abbonamento, così si scrivono una volta sola.
// ctx: { t, name (codice -> nome), personLabel (codice persona -> "Nome (Gruppo)"), isGroup }

export function eventTitle(ev, { t, name, personLabel }) {
  if (ev.type === 'birthday') return t('ev.birthday', { name: personLabel(ev.person), age: ev.age });
  if (ev.type === 'debutAnniversary') return `${name(ev.artist)} · ${t('ev.debutAnniversary', { years: ev.years })}`;
  const who = (ev.artists || []).map((a) => name(a)).join(', ');
  if (ev.type === 'releaseAnniversary') return `${who} · ${t('ev.releaseAnniversary', { years: ev.years, title: ev.title || '' })}`;
  if (ev.type === 'debut') return `${who} · ${ev.title || t('ev.debut')}`;
  // senza titolo annunciato: il tipo di uscita (es. "Comeback", "Japanese Comeback")
  return `${who} · ${ev.title || ev.kind || t('ev.release')}`;
}

export function eventSub(ev, { t, name, isGroup }) {
  const parts = [];
  if (ev.type === 'birthday') {
    const via = ev.via.filter((v) => v !== ev.person && isGroup(v)).map((v) => name(v));
    if (via.length) parts.push(via.join(', '));
    if (ev.leapNote) parts.push(t('ev.leap'));
  } else if (ev.type === 'release' || ev.type === 'debut') {
    if (ev.kind) parts.push(ev.kind);
    if (ev.localTime) parts.push(t('ev.timeLocal', { t: ev.localTime }));
  }
  return parts.join(' · ');
}

export const EV_ICON = { birthday: '🎂', debutAnniversary: '✨', releaseAnniversary: '💿', release: '💿', debut: '🌟' };
