// Regole per le foto di Wikimedia Commons.

// Solo licenze che permettono di ripubblicare la foto citando l'autore.
export function isFreeLicense(name = '') {
  const n = name.trim();
  return /^(CC0|Public domain|PD\b|PD-|CC BY(-SA)? \d(\.\d)?)/i.test(n) && !/\bNC\b|\bND\b/i.test(n);
}

// L'autore su Commons arriva come HTML ("<a href=...>Nome</a>"): si tiene solo il testo.
export function cleanArtist(html = '') {
  return html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
}

// Nome del file salvato da noi: il codice dell'artista; le miniature sono sempre WebP.
export function photoName(id) {
  return `${id}.webp`;
}
