# Istruzioni per l'assistente (Antigravity, Claude o altri)

Questo file lo leggono gli assistenti di programmazione quando lavorano su K-alendar.
Il repository è **pubblico**: qui non vanno mai dati personali.

## Chi ci lavora

- Chi porta avanti il progetto **non programma**. Rispondi **in italiano**, con parole semplici, senza gergo tecnico. Se una parola tecnica serve, spiegala in una frase.
- **Chiedi invece di indovinare** quando una scelta cambia come funziona o come appare l'app. Proponi le opzioni con pro e contro, poi la scelta spetta a chi cura il progetto.
- Prima di cose difficili da annullare (cancellare file, riscrivere la storia di git, cambiare i segreti, pubblicare qualcosa fuori da GitHub) chiedi conferma.
- Dopo ogni modifica di' in breve cosa è cambiato, dove si vede nell'app e cosa **non** è stato provato (per esempio "non provato su un telefono vero").

## Cos'è

K-alendar: calendario dei comeback K-pop (uscite, compleanni, anniversari di debutto) degli artisti che segui.
- Sito (PWA): https://cyberkawaii.github.io/k-alendar/ — lo usano anche gli amici con iPhone.
- App Android (Capacitor): APK firmato pubblicato nella pagina Releases del repository.
- Niente account, niente server, niente statistiche: le scelte restano sul telefono (localStorage).

## Regole fisse (non si cambiano)

1. **Se non c'è una fonte, l'evento non c'è.** Mai inventare o indovinare una data. Se si sa solo il mese, si mostra solo il mese (vale anche per l'anno).
2. **Nessun dato personale nel repository**: né di chi lo cura né dei suoi amici. Niente tracciamento, nessun server che tenga dati di chi usa l'app.
3. **kprofiles.com** è la fonte principale e affidabile. Hanno dato il permesso per le liste dei comeback, a condizione di citarli con un link alla lista originale su ogni evento. I loro **testi non si copiano mai** (lo chiedono sulle pagine): per profili e curiosità l'app manda al profilo su kprofiles con un link.
4. Le **curiosità (fun facts)** di kprofiles non si usano finché kprofiles non risponde sì alla richiesta di permesso (ancora in attesa). Le curiosità calcolate dai dati (es. "il più giovane") sono state tolte apposta: non rimetterle.
5. Ogni correzione a mano in `catalog/overrides.json` deve avere un link `source`, altrimenti la costruzione si ferma.
6. Ogni artista e persona si identifica con un codice unico (`Q…` di Wikidata o `kp-…`), mai col nome.
7. Foto solo con licenze libere (Wikimedia Commons), con autore e licenza visibili.
8. Lo **stile dei testi** dell'app (tono, parole) non si cambia senza chiedere.

## Cose segrete o private (mai nel repository)

- `firma-app/`: la chiave che firma l'app Android e le sue password. È esclusa da git. **Senza questa chiave non si possono più pubblicare aggiornamenti installabili sopra l'app già installata**: va tenuta anche in una copia di sicurezza fuori dal computer.
- Le stesse informazioni stanno nei *secrets* del repository su GitHub (`KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`, `KEY_ALIAS`, `KEY_PASSWORD`), che usa la costruzione automatica dell'APK.
- `messaggio-kprofiles-curiosita.txt`: bozza del messaggio a kprofiles, esclusa da git.
- Le password le inserisce sempre la persona, mai l'assistente.

## Com'è fatto (dettagli tecnici nel README, sezioni "Data sources" e "For developers")

- `app/`: l'app, HTML/CSS/JavaScript senza passaggi di costruzione. `app/js/main.js` è il centro (un solo gestore dei clic con attributi `data-…`), `store.js` salva le scelte (controllate da `cleanState`), `i18n.js` ha i testi in italiano e inglese (ogni testo nuovo va in **tutte e due** le lingue), `guide.js` è la Guida dentro l'app.
- `scripts/`: il robot che costruisce catalogo, eventi, foto e calendari in abbonamento.
- `catalog/`: i dati prodotti dal robot e le correzioni a mano.
- `android/`: app Android; widget in `KWidgetProvider.java` (disegna) e `KWidgetPlugin.java` (riceve i dati dall'app).
- `.github/workflows/`: `daily.yml` (robot giornaliero, apre una issue `robot` se qualcosa va storto), `pages.yml` (pubblica il sito), `android.yml` (costruisce l'APK, lo prova su un emulatore e lo pubblica in Releases solo se resta aperto).

## Come si lavora

- Prova: `npm test` (devono passare tutti). Sito in locale: `npm run serve`, poi http://localhost:8080.
- Prima di cominciare: `git pull` (il robot giornaliero aggiunge commit da solo).
- **Per ogni nuova versione**: aumentare `APP_VERSION` in `app/js/main.js`, aggiungere in cima ad `app/changelog.json` le novità in italiano e inglese (un test controlla che le versioni coincidano) e aumentare `VERSION` in `app/sw.js`. Se si aggiunge un file JS, va anche nell'elenco dei file da tenere offline in `app/sw.js`.
- I file usano a capo in stile Windows (CRLF): mantenerlo quando li modifichi.
- Messaggi di commit in italiano, semplici, che dicono cosa cambia per chi usa l'app. Su `main` si pubblica direttamente: un push aggiorna il sito e, se cambia l'app, costruisce un nuovo APK.
- Dopo il push controllare che le azioni su GitHub finiscano bene.

## Lasciato in sospeso (dicembre 2026)

- **Tasto unico per Google Calendar** con tutti i propri artisti: oggi c'è un calendario in abbonamento per ogni artista (`app/cal/…`, file statici). Unirli richiede un piccolo servizio online (es. Cloudflare Workers gratuito, senza salvare dati). Proposto, **in attesa di decisione**.
- **Curiosità di kprofiles**: in attesa della risposta di kprofiles.
- **Da provare su un telefono vero**: nuovi stili del widget (0.11.0), tasto Indietro (corretto in 0.10.1), salvataggio/caricamento del file con le scelte, tocco sulle notifiche, uso senza connessione, abbonamento da Google Calendar. Già provati e funzionanti: notifiche, widget con la settimana, cartolina.
