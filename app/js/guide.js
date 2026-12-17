// La guida dentro l'app, in italiano e inglese. Va aggiornata a ogni modifica dell'app.

export const GUIDE = {
  it: [
    {
      h: 'Cos’è K-alendar',
      p: [
        'Un calendario dei comeback K-pop (e non solo) per gli artisti che segui tu: uscite, debutti, anniversari e compleanni dei membri.',
        'Non serve un account: le tue scelte restano su questo telefono o browser.',
      ],
    },
    {
      h: 'Il calendario',
      p: [
        'In <b>Calendario</b> scegli <b>Mese</b> (tocca un giorno per vedere i suoi eventi e i prossimi appuntamenti del mese) oppure <b>30 giorni</b>. Sotto il titolo scegli cosa vedere: <b>Uscite</b> (comeback, album, singoli, debutti) o <b>Ricorrenze</b> (compleanni e anniversari).',
        'Compaiono i compleanni dei membri attuali dei gruppi che segui (e delle persone che segui da sole) e gli anniversari di debutto. Gli anniversari si calcolano ogni anno; quello di debutto c’è solo per i gruppi di cui si conosce il giorno preciso.',
        'Comeback, debutti e uscite arrivano ogni giorno in automatico dalle liste mensili di <b>kprofiles.com</b> (usate con il loro permesso). Ognuno ha il link alla lista originale e uno stato: <b>confermato</b> (già uscito o in lista per quel giorno), <b>annunciato</b> o <b>rumor</b>. Se si sa solo il mese, l’evento va in “Giorno da confermare”; se si sa solo l’anno o il trimestre, non compare. Le uscite di un membro compaiono anche con il suo gruppo.',
        'Se due fonti danno date diverse vedi un avviso con tutte le date. Se una fonte non risponde, l’app tiene gli ultimi dati e scrive “fonte non aggiornata dal…”.',
        'Gli orari (spesso quelli coreani) sono già convertiti nel fuso orario del tuo telefono.',
        'Per vedere solo alcuni artisti, apri il pulsante filtro in alto a destra e tocca i loro nomi: quelli spenti sono nascosti. <b>Tutti</b> li riaccende.',
      ],
    },
    {
      h: 'Scegliere gli artisti',
      p: [
        'Apri <b>Catalogo</b> e cerca un gruppo, un solista o anche il nome di un membro: se scrivi “Felix” trovi gli Stray Kids.',
        'Premi <b>+</b> sulla foto (o <b>Segui</b> nella scheda). Puoi seguire un gruppo intero oppure, aprendo la sua scheda, solo alcuni membri con la stellina.',
        'Gli omonimi non si confondono: ogni persona ha un codice unico. Quando due persone hanno lo stesso nome, accanto compare il gruppo, per esempio “Hyunjin (Stray Kids)”.',
        'Per smettere di seguire qualcuno premi di nuovo il pulsante, oppure tocca <b>Modifica</b> in <b>I miei</b>.',
      ],
    },
    {
      h: 'I colori',
      p: [
        'Ogni artista che segui riceve un colore diverso, che userai per riconoscerlo nel calendario.',
        'Per cambiarlo, in <b>I miei</b> tocca la foto o il pallino accanto al nome, oppure apri la scheda dell’artista.',
      ],
    },
    {
      h: 'Novità e archivio',
      p: [
        "In cima al <b>Calendario</b> trovi <b>Novità dall’ultima volta</b>: le uscite annunciate da quando hai aperto l’app l’ultima volta, quelle che ora hanno il giorno preciso e quelle che hanno cambiato data. Tocca <b>Visto</b> per toglierle. Le uscite degli artisti appena aggiunti non contano come novità.",
        "In fondo alle <b>Uscite</b> c’è <b>Uscite passate</b>: le uscite dei tuoi artisti nell’ultimo anno. Nella scheda di ogni artista trovi le sue prossime uscite e quelle dell’ultimo anno.",
        "Aprendo un’uscita trovi <b>Cerca per ascoltare</b> (Spotify, YouTube, Apple Music): sono ricerche con il nome dell’artista e il titolo, non il brano preciso.",
      ],
    },
    {
      h: 'Promemoria e calendario del telefono',
      p: [
        "In <b>Impostazioni → Quando avvisare</b> scegli se avere l’avviso una settimana prima, il giorno prima e/o il giorno stesso. Vale per le notifiche dell’app Android e per il file <b>Aggiungi al calendario</b>.",
        "<b>Calendario che si aggiorna da solo</b> (in Impostazioni, in I miei o nella scheda di un artista): aggiungi un artista al calendario del telefono una volta sola e le novità arrivano da sole. Su iPhone tocca <b>iPhone / Apple</b>; su Android tocca <b>Google</b>. Il calendario ricontrolla ogni qualche ora (Google a volte solo una volta al giorno).",
        "App Android: puoi mettere sulla schermata del telefono il widget <b>K-alendar</b> con il conto alla rovescia per il prossimo evento. Tieni premuto su uno spazio vuoto della schermata → Widget → K-alendar. Se lo allunghi verso il basso, mostra anche i giorni con eventi di tutta la settimana. Colori, trasparenza, grandezza del testo e angoli li scegli in Impostazioni → Widget.",
      ],
    },
    {
      h: 'Condividere',
      p: [
        "In <b>I miei</b>, il pulsante di condivisione in alto crea un link con i tuoi artisti da mandare a un’amica: aprendolo, sceglie chi aggiungere. Nel link ci sono solo i codici degli artisti, niente di personale. Il link apre il sito (non l’app Android).",
        "Aprendo un evento, <b>Crea cartolina</b> genera un’immagine con nome, data e foto in 3 stili (Viola-rosa, Colore artista o Scuro OLED) da mandare in chat o mettere nelle storie. Se c’è la foto, sotto sono scritti l’autore e la licenza, come chiede la licenza.",
      ],
    },
    {
      h: 'Passare le scelte a un altro telefono',
      p: [
        'In <b>Impostazioni</b> premi <b>Salva in un file</b>: ottieni un piccolo file con gli artisti, i colori, gli avvisi e lo stile del widget.',
        'Sull’altro telefono apri K-alendar, <b>Impostazioni → Carica da un file</b> e scegli quel file.',
      ],
    },
    {
      h: 'Da dove vengono i dati',
      p: [
        'Gruppi, solisti, membri, compleanni e debutti vengono soprattutto dai profili di <a href="https://kprofiles.com" target="_blank" rel="noopener">kprofiles</a> (ogni scheda ha il link al suo profilo), e poi da <a href="https://www.wikidata.org" target="_blank" rel="noopener">Wikidata</a>, un archivio libero collegato a Wikipedia. Alcuni errori sono corretti a mano, sempre con un link alla fonte.',
        'Regola fissa: se non c’è una fonte, il dato non c’è. Se si conosce solo l’anno o il mese, K-alendar mostra solo quello e non inventa il giorno.',
        'Per questo alcuni gruppi non hanno ancora la data di debutto precisa: si completerà man mano.',
        'Quando manca una data di nascita, K-alendar la cerca anche su Wikipedia e MusicBrainz, sempre nella pagina di quella persona. Se non la trova, nella scheda c’è scritto “data non ancora disponibile”.',
        'La fonte principale per gruppi e membri è <a href="https://kprofiles.com" target="_blank" rel="noopener">kprofiles.com</a>, aggiornata molto in fretta: formazione (chi è entrato e chi è uscito), nomi come li scrivono i fan, compleanni, debutto, fandom e colore ufficiale. In fondo alla scheda c’è il link al profilo. Una pagina si usa solo se i suoi membri corrispondono a quelli del gruppo giusto, così gli omonimi non si confondono.',
        'Se kprofiles e Wikidata danno date diverse, vale quella di kprofiles e compare un avviso con l’altra. Wikidata resta per le foto, per i gruppi che kprofiles non ha e come riserva.',
        'Pochi nomi esistono solo in coreano: sotto compare una traslitterazione automatica (per esempio “Miyao”), che serve solo a leggerli e a cercarli.',
      ],
    },
    {
      h: 'Le foto',
      p: [
        'Le foto vengono da <a href="https://commons.wikimedia.org" target="_blank" rel="noopener">Wikimedia Commons</a> e sono solo foto con licenza libera. Nella scheda di ogni artista trovi chi l’ha scattata e la licenza.',
        'Le foto sono copiate sul sito di K-alendar, così il tuo telefono non contatta altri siti mentre usi l’app.',
        'Dove non esiste una foto libera si vedono le iniziali colorate.',
      ],
    },
    {
      h: 'Senza connessione',
      p: ['K-alendar funziona anche offline con i dati dell’ultimo aggiornamento.'],
    },
    {
      h: 'Privacy',
      p: ['Niente account, niente server con i tuoi dati, niente statistiche o tracciamento.'],
    },
  ],
  en: [
    {
      h: 'What K-alendar is',
      p: [
        'A calendar of K-pop comebacks (and more) for the artists you follow: releases, debuts, anniversaries and members’ birthdays.',
        'No account needed: your choices stay on this phone or browser.',
      ],
    },
    {
      h: 'The calendar',
      p: [
        'In <b>Calendar</b> pick <b>Month</b> (tap a day to see its events and the next upcoming days of the month) or <b>30 days</b>. Below the header choose what to see: <b>Releases</b> (comebacks, albums, singles, debuts) or <b>Occasions</b> (birthdays and anniversaries).',
        'You’ll see birthdays of current members of the groups you follow (and of people you follow on their own) and debut anniversaries. Anniversaries are worked out every year; the debut one only shows for groups whose exact debut day is known.',
        'Comebacks, debuts and releases arrive automatically every day from the monthly lists of <b>kprofiles.com</b> (used with their permission). Each links to the original list and has a status: <b>confirmed</b> (already out or listed for that day), <b>announced</b> or <b>rumor</b>. If only the month is known, the event goes under “Day to be confirmed”; if only the year or quarter is known, it isn’t shown. A member’s releases also show with their group.',
        'If two sources give different dates you’ll see a warning with all of them. If a source stops answering, the app keeps the latest data and says “source not updated since…”.',
        'Times (often Korean ones) are already converted to your phone’s time zone.',
        'To see only some artists, tap the filter button at the top right and tap their names: dimmed ones are hidden. <b>All</b> turns them back on.',
      ],
    },
    {
      h: 'Picking artists',
      p: [
        'Open <b>Catalog</b> and search for a group, a soloist or even a member’s name: typing “Felix” finds Stray Kids.',
        'Tap <b>+</b> on the photo (or <b>Follow</b> on its page). You can follow a whole group or, from its page, just some members with the star.',
        'People with the same name don’t get mixed up: everyone has a unique code. When two people share a name, their group is shown next to it, e.g. “Hyunjin (Stray Kids)”.',
        'To stop following someone, tap the button again, or tap <b>Edit</b> in <b>Mine</b>.',
      ],
    },
    {
      h: 'Colors',
      p: [
        'Every artist you follow gets a different color, so you can spot them in the calendar.',
        'To change it, tap the photo or dot next to the name in <b>Mine</b>, or open the artist’s page.',
      ],
    },
    {
      h: 'News and archive',
      p: [
        "At the top of the <b>Calendar</b> you find <b>New since last time</b>: releases announced since you last opened the app, those that now have the exact day and those whose date changed. Tap <b>Got it</b> to clear them. Releases of artists you just added don’t count as news.",
        "At the bottom of <b>Releases</b> there is <b>Past releases</b>: your artists’ releases of the past year. Each artist’s page shows their upcoming releases and those of the past year.",
        "Open a release to find <b>Search to listen</b> (Spotify, YouTube, Apple Music): these are searches with the artist name and title, not the exact track.",
      ],
    },
    {
      h: 'Reminders and your phone calendar',
      p: [
        "In <b>Settings → When to remind</b> choose a reminder a week before, the day before and/or on the day. It applies to the Android app notifications and to the <b>Add to calendar</b> file.",
        "<b>Self-updating calendar</b> (in Settings, in Mine or on an artist’s page): add an artist to your phone calendar once and news arrives by itself. On iPhone tap <b>iPhone / Apple</b>; on Android tap <b>Google</b>. The calendar checks again every few hours (Google sometimes only once a day).",
        "Android app: you can put the <b>K-alendar</b> widget on your home screen, with a countdown to the next event. Long-press an empty spot on the home screen → Widgets → K-alendar. Make it taller to also see the days with events for the whole week. Choose colours, transparency, text size and corners in Settings → Widget.",
      ],
    },
    {
      h: 'Sharing',
      p: [
        "In <b>Mine</b>, the share button at the top makes a link with your artists to send to a friend: opening it, they choose who to add. The link only holds artist codes, nothing personal. The link opens the website (not the Android app).",
        "Open an event and tap <b>Create postcard</b> for an image with name, date and photo in 3 styles (Purple-pink, Artist color or Dark OLED) to send in a chat or post in stories. If there is a photo, its author and license are written under it, as the license requires.",
      ],
    },
    {
      h: 'Moving your choices to another phone',
      p: [
        'In <b>Settings</b> tap <b>Save to a file</b>: you get a small file with your artists, colors, reminders and widget style.',
        'On the other phone open K-alendar, <b>Settings → Load from a file</b> and pick that file.',
      ],
    },
    {
      h: 'Where the data comes from',
      p: [
        'Groups, soloists, members, birthdays and debuts come mainly from the <a href="https://kprofiles.com" target="_blank" rel="noopener">kprofiles</a> profiles (every page links to its profile), and then from <a href="https://www.wikidata.org" target="_blank" rel="noopener">Wikidata</a>, a free database linked to Wikipedia. Some mistakes are fixed by hand, always with a link to the source.',
        'Fixed rule: no source, no data. If only the year or month is known, K-alendar shows just that and never makes up the day.',
        'That’s why some groups don’t have an exact debut date yet: it will be filled in over time.',
        'When a birth date is missing, K-alendar also looks on Wikipedia and MusicBrainz, always on that person’s own page. If none is found, the page says “date not available yet”.',
        'The main source for groups and members is <a href="https://kprofiles.com" target="_blank" rel="noopener">kprofiles.com</a>, which is updated very quickly: lineups (who joined and who left), names as fans write them, birthdays, debut, fandom and official color. The profile link is at the bottom of each page. A page is used only if its members match the right group, so namesakes never get mixed up.',
        'If kprofiles and Wikidata give different dates, the kprofiles one is used and a warning shows the other. Wikidata stays for photos, for groups kprofiles doesn’t have, and as a fallback.',
        'A few names exist only in Korean: an automatic romanization is shown below them (e.g. “Miyao”), just to help read and search them.',
      ],
    },
    {
      h: 'Photos',
      p: [
        'Photos come from <a href="https://commons.wikimedia.org" target="_blank" rel="noopener">Wikimedia Commons</a>, free licenses only. Each artist’s page shows who took the photo and its license.',
        'Photos are copied to K-alendar’s own site, so your phone doesn’t contact other sites while you use the app.',
        'Where no free photo exists, colored initials are shown.',
      ],
    },
    {
      h: 'Offline',
      p: ['K-alendar also works offline with the data from the last update.'],
    },
    {
      h: 'Privacy',
      p: ['No account, no server holding your data, no stats or tracking.'],
    },
  ],
};
