// Segnalazioni: l'app prepara un messaggio e apre la condivisione del telefono (WhatsApp, Telegram, email…).
// Chi segnala sceglie a chi mandarlo. Niente server, niente account e niente dati della persona o del telefono:
// nel messaggio ci sono solo l'artista o l'evento, la fonte e la versione dell'app.

/**
 * @param o.kind 'event' | 'artist' | 'missing'
 * @param o.t    funzione delle traduzioni
 */
export function buildReport({ kind, t, version, name, id, title, when, sources = [], page }) {
  const L = [t('rep.head')];
  if (kind === 'event') {
    L.push(`${t('rep.event')}: ${title}`, `${t('ev.when')}: ${when}`);
    if (id) L.push(`${t('rep.code')}: ${id}`);
  } else if (kind === 'artist') {
    L.push(`${t('rep.artist')}: ${name}`, `${t('rep.code')}: ${id}`);
  } else {
    L.push(t('rep.missingHead'));
  }
  for (const s of sources) if (s) L.push(`${t('ev.sources')}: ${s}`);
  if (page) L.push(page);
  L.push(t('set.version', { v: version }), '', kind === 'missing' ? t('rep.missingAsk') : t('rep.ask'));
  return L.join('\n');
}

// condivisione: app Android (plugin Share), poi quella del browser (iPhone, Android), altrimenti copia il testo
export async function shareText(text, { title } = {}) {
  const native = window.Capacitor?.isNativePlatform?.() && window.Capacitor?.Plugins?.Share;
  try {
    if (native) {
      await native.share({ title, text, dialogTitle: title });
      return 'shared';
    }
    if (navigator.share) {
      await navigator.share({ title, text });
      return 'shared';
    }
  } catch (err) {
    if (err?.name === 'AbortError' || /cancel/i.test(err?.message || '')) return 'cancelled';
  }
  try {
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    return 'failed';
  }
}
