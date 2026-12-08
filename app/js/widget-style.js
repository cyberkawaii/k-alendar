// Aspetto del widget dell'app Android: stili di colore, trasparenza, testo, angoli.
// Le scelte restano sul telefono; qui si controllano e si traducono nei colori che il widget disegna.

// colori dello sfondo (dall'alto a sinistra al basso a destra) e del testo
export const WIDGET_STYLES = {
  grad: { bg: ['#7C3AED', '#C026D3', '#EC4899'], text: '#FFFFFF' },
  dark: { bg: ['#1F1B2E', '#262038', '#2E2545'], text: '#FFFFFF' },
  light: { bg: ['#FFFFFF', '#FBF8FF', '#F3EDFB'], text: '#2A2142' },
  lilac: { bg: ['#EDE4FD', '#E1D2FB', '#D6C2F7'], text: '#3B2A66' },
  pink: { bg: ['#FDE7F0', '#FAD3E3', '#F6BFD6'], text: '#6B2248' },
  ocean: { bg: ['#2563EB', '#0EA5E9', '#14B8A6'], text: '#FFFFFF' },
  sunset: { bg: ['#F97316', '#F43F5E', '#EC4899'], text: '#FFFFFF' },
  mint: { bg: ['#DCFCE7', '#C7F5DC', '#B4EDD0'], text: '#14532D' },
  artist: null, // il colore dell'artista del prossimo evento
};

export const WIDGET_OPTIONS = {
  alpha: [100, 80, 60, 40],
  size: ['s', 'm', 'l'],
  radius: ['none', 'm', 'l'],
  head: ['on', 'off'],
};

export const WIDGET_DEFAULT = { style: 'grad', alpha: 100, size: 'm', radius: 'm', head: 'on' };

// scelte salvate controllate una per una: quelle non valide tornano come all'inizio
export function cleanWidget(w) {
  const out = { ...WIDGET_DEFAULT };
  if (!w || typeof w !== 'object') return out;
  if (Object.hasOwn(WIDGET_STYLES, w.style)) out.style = w.style;
  for (const [k, list] of Object.entries(WIDGET_OPTIONS)) if (list.includes(w[k])) out[k] = w[k];
  return out;
}

const hex2 = (n) => Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, '0');
const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const shade = (c, f) => '#' + rgb(c).map((v) => hex2(v * f)).join('').toUpperCase();
const light = (c) => {
  const [r, g, b] = rgb(c);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.55;
};

// colori finali: per lo stile "artista" si parte dal colore dell'artista e si scurisce verso il basso
export function widgetColors(w, artistColor) {
  const s = WIDGET_STYLES[w.style];
  if (s) return s;
  const c = /^#[0-9a-f]{6}$/i.test(artistColor || '') ? artistColor.toUpperCase() : null;
  if (!c) return WIDGET_STYLES.grad;
  return { bg: [c, shade(c, 0.85), shade(c, 0.7)], text: light(shade(c, 0.85)) ? '#1F1B2E' : '#FFFFFF' };
}

export const SIZE_SCALE = { s: 0.88, m: 1, l: 1.14 };
export const RADIUS_DP = { none: 4, m: 24, l: 36 };
