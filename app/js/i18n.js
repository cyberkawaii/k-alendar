// Testi dell'app in italiano e inglese.

const STRINGS = {
  it: {
    'tab.calendar': 'Calendario',
    'tab.mine': 'I miei',
    'tab.catalog': 'Catalogo',
    'tab.guide': 'Guida',
    'tab.settings': 'Impostazioni',

    'cal.title': 'Calendario',
    'cal.soon': 'Il calendario mese per mese e la lista dei prossimi 30 giorni arrivano nella prossima tappa.',
    'cal.following': 'Stai seguendo {n} artisti: i loro eventi compariranno qui.',
    'cal.none': 'Comincia scegliendo dal catalogo gli artisti che segui.',

    'mine.title': 'I miei artisti',
    'mine.empty': 'Non segui ancora nessuno.',
    'mine.goCatalog': 'Apri il catalogo',
    'mine.groups': 'Gruppi',
    'mine.people': 'Persone',
    'mine.color': 'Cambia colore',
    'mine.remove': 'Togli',

    'cat.title': 'Catalogo',
    'cat.search': 'Cerca un gruppo, un solista o un membro…',
    'cat.all': 'Tutti',
    'cat.groups': 'Gruppi',
    'cat.solo': 'Persone',
    'cat.count': '{n} risultati',
    'cat.more': 'Mostra altri',
    'cat.noResults': 'Nessun risultato. Se un artista manca, segnalacelo!',
    'cat.memberMatch': 'ha un membro con questo nome',
    'cat.loading': 'Carico il catalogo…',
    'cat.error': 'Non riesco a caricare il catalogo. Controlla la connessione e riprova.',

    'follow': 'Segui',
    'following': 'Seguito',
    'kind.group': 'Gruppo',
    'kind.subunit': 'Sotto-unità di {g}',
    'kind.person': 'Persona',
    'memberOf': 'Membro di {g}',
    'formerMemberOf': 'Ex membro di {g}',

    'det.debut': 'Debutto',
    'det.disbanded': 'Scioglimento',
    'det.members': 'Membri',
    'det.former': 'Ex membri',
    'det.subunits': 'Sotto-unità',
    'det.birth': 'Nascita',
    'det.groups': 'Gruppi',
    'det.realName': 'Nome completo',
    'det.source': 'Fonte',
    'det.sourceData': 'Dati da Wikidata',
    'det.fixedBy': 'corretto a mano',
    'det.color': 'Colore',
    'det.close': 'Chiudi',
    'det.followMember': 'Segui solo questa persona',
    'det.yearOnly': 'si conosce solo l’anno',
    'det.monthOnly': 'si conosce solo il mese',
    'det.left': 'fino al {d}',

    'set.title': 'Impostazioni',
    'set.lang': 'Lingua',
    'set.auto': 'Automatico',
    'set.theme': 'Tema',
    'set.light': 'Chiaro',
    'set.dark': 'Scuro',
    'set.backup': 'Salva e ripristina le tue scelte',
    'set.backupHelp': 'Crea un file con gli artisti che segui e i loro colori, per esempio per passarli a un altro telefono.',
    'set.export': 'Salva in un file',
    'set.import': 'Carica da un file',
    'set.imported': 'Fatto: ora segui {n} artisti.',
    'set.importConfirm': 'Le scelte attuali verranno sostituite da quelle del file. Continuare?',
    'set.importError': 'Questo file non è un salvataggio di K-alendar.',
    'set.data': 'Dati',
    'set.catalogDate': 'Catalogo aggiornato il {d}',
    'set.catalogSource': 'Gruppi, membri, compleanni e debutti vengono da Wikidata (dati liberi, CC0).',
    'set.privacy': 'Privacy: le tue scelte restano solo su questo dispositivo. Niente account, niente server, niente statistiche.',
    'set.version': 'Versione {v}',
  },
  en: {
    'tab.calendar': 'Calendar',
    'tab.mine': 'Mine',
    'tab.catalog': 'Catalog',
    'tab.guide': 'Guide',
    'tab.settings': 'Settings',

    'cal.title': 'Calendar',
    'cal.soon': 'The month-by-month calendar and the next-30-days list are coming in the next step.',
    'cal.following': 'You follow {n} artists: their events will show up here.',
    'cal.none': 'Start by picking the artists you follow from the catalog.',

    'mine.title': 'My artists',
    'mine.empty': 'You don’t follow anyone yet.',
    'mine.goCatalog': 'Open the catalog',
    'mine.groups': 'Groups',
    'mine.people': 'People',
    'mine.color': 'Change color',
    'mine.remove': 'Remove',

    'cat.title': 'Catalog',
    'cat.search': 'Search a group, soloist or member…',
    'cat.all': 'All',
    'cat.groups': 'Groups',
    'cat.solo': 'People',
    'cat.count': '{n} results',
    'cat.more': 'Show more',
    'cat.noResults': 'No results. If an artist is missing, let us know!',
    'cat.memberMatch': 'has a member with this name',
    'cat.loading': 'Loading the catalog…',
    'cat.error': 'Can’t load the catalog. Check your connection and try again.',

    'follow': 'Follow',
    'following': 'Following',
    'kind.group': 'Group',
    'kind.subunit': 'Sub-unit of {g}',
    'kind.person': 'Person',
    'memberOf': 'Member of {g}',
    'formerMemberOf': 'Former member of {g}',

    'det.debut': 'Debut',
    'det.disbanded': 'Disbanded',
    'det.members': 'Members',
    'det.former': 'Former members',
    'det.subunits': 'Sub-units',
    'det.birth': 'Born',
    'det.groups': 'Groups',
    'det.realName': 'Full name',
    'det.source': 'Source',
    'det.sourceData': 'Data from Wikidata',
    'det.fixedBy': 'fixed by hand',
    'det.color': 'Color',
    'det.close': 'Close',
    'det.followMember': 'Follow just this person',
    'det.yearOnly': 'only the year is known',
    'det.monthOnly': 'only the month is known',
    'det.left': 'until {d}',

    'set.title': 'Settings',
    'set.lang': 'Language',
    'set.auto': 'Automatic',
    'set.theme': 'Theme',
    'set.light': 'Light',
    'set.dark': 'Dark',
    'set.backup': 'Save and restore your choices',
    'set.backupHelp': 'Creates a file with the artists you follow and their colors, for example to move them to another phone.',
    'set.export': 'Save to a file',
    'set.import': 'Load from a file',
    'set.imported': 'Done: you now follow {n} artists.',
    'set.importConfirm': 'Your current choices will be replaced by the ones in the file. Continue?',
    'set.importError': 'This file isn’t a K-alendar save.',
    'set.data': 'Data',
    'set.catalogDate': 'Catalog updated on {d}',
    'set.catalogSource': 'Groups, members, birthdays and debuts come from Wikidata (free data, CC0).',
    'set.privacy': 'Privacy: your choices stay on this device only. No account, no server, no tracking.',
    'set.version': 'Version {v}',
  },
};

let lang = 'it';

export function chooseLang(pref) {
  if (pref === 'it' || pref === 'en') lang = pref;
  else lang = (navigator.language || 'en').toLowerCase().startsWith('it') ? 'it' : 'en';
  document.documentElement.lang = lang;
  return lang;
}

export const currentLang = () => lang;

export function t(key, vars = {}) {
  const s = STRINGS[lang][key] ?? STRINGS.en[key] ?? key;
  return s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? `{${k}}`));
}

export const LANGS = Object.keys(STRINGS);
export { STRINGS };
