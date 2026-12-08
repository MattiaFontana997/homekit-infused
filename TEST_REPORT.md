# Collaudo HKI Alpha 0.9 — revisione 36

**Data:** 8 dicembre 2026, Europe/Rome. **Esito:** collaudo eseguito con correzioni frontend/backend; Beta 1.0 non ancora approvata per l'accessibilità dei renderer esterni.

## Ambiente e perimetro

- Repository locale: `C:\Users\mattd\homekit-infused`.
- Base: `dev/ha-2026-docker`, commit `f3cc7ed` (revisione 36).
- Branch di lavoro: `codex/hki-alpha09-r36-collaudo`. Nessun push.
- HA: immagine Docker `ghcr.io/home-assistant/home-assistant:2026.12.0`, integrazione `hki_lab` 0.9.0, Python 3.14 nel container.
- Browser: Chrome 158.0.8127.88, Playwright 1.58.2, axe-core/Playwright 4.11.1, Node 26.13.0.
- Desktop 1440×1000; tablet 820×1180 e smartphone 390×844, entrambi con touch e modalità mobile simulate. Un solo motore Chromium; nessun dispositivo fisico comandato.
- Accesso effettuato manualmente dall'utente. Il profilo autenticato è fuori dal repository, in `%TEMP%\hki-playwright-auth-r36`. Nessun token, password, HAR, video o trace aggiunto ai file versionati.

Il prodotto eseguito da HA è il frontend indipendente `lab/seed/www/hki-lab-card.js` e il backend `lab/seed/custom_components/hki_lab`. I file storici HKI 5 in `hki-base`, `packages` e `hki-user` non sono caricati da questo laboratorio: non sono stati modificati né dichiarati compatibili con HA 2026.

L'analisi ha seguito i renderer nel relativo Shadow DOM, i comandi `hass.callService`, le bozze dell'editor e i messaggi WebSocket. Nel backend sono stati verificati validatori, store condiviso/personale, lock, revisioni e guardie amministratore; il backup condiviso non esporta lo store personale. La scoperta delle entità Demo delimita le interazioni ai dispositivi simulati. Le prove in memoria coprono anche errori che non sarebbe corretto provocare sugli archivi live.

## Risultati complessivi

La baseline frontend, la validazione della configurazione HA e lo smoke backend sono superati. La nuova suite backend isolata passa **17 test su 17**, con ulteriori sotto-casi per validatori, permessi, condizioni e limiti.

La matrice browser contiene **72 scenari distinti**, comprendenti 18 combinazioni tema/modalità/dispositivo. Dopo le ripetizioni mirate, l'esito più recente di ciascuno scenario è:

| Dispositivo | Superati | Falliti | Saltati |
|---|---:|---:|---:|
| Desktop | 23 | 1 | 0 |
| Tablet | 22 | 1 | 1 |
| Smartphone | 22 | 1 | 1 |
| **Totale** | **67** | **3** | **2** |

I tre fallimenti sono lo stesso controllo rigoroso di accessibilità integrata della Demo, ripetuto sui tre viewport. Le due prove saltate sono le ripetizioni tablet/smartphone dell'evento Scheduler a browser chiuso: l'evento reale è stato eseguito e superato su desktop; l'interfaccia Scheduler è stata verificata su tutti i viewport.

**Tracciabilità delle ripetizioni:** l'ultima esecuzione completa ha prodotto 66 superati, 4 falliti e 2 saltati. Uno dei quattro fallimenti era un blocco preventivo della fixture: Chrome aveva caricato una classe HKI precedente dalla cache, rilevata confrontandone l'hash con il sorgente. Il test funzionale non è stato eseguito su quel codice. Dopo aver corretto il caricamento del modulo, tutti gli 8 scenari funzionali tablet sono passati. La successiva verifica di temi e dipendenze conserva separatamente i risultati del controllo accessibilità, senza nasconderli con retry automatici o fallimenti attesi.

## Funzionalità verificate

| Area | Prove effettuate | Esito e livello |
|---|---|---|
| Home, Menu, Demo | Navigazione reale, titoli, sezioni, screenshot e overflow orizzontale | Superato sui tre viewport |
| Controlli semplici | Toggle dei booleani `lab_*`, aggiornamento dello stato e apertura dei dettagli HA | Superato, browser + HA reale |
| Slider e sensori | Modifica della temperatura simulata e aggiornamento della card informativa | Superato, browser + HA reale |
| Luci dettagliate | Accensione, luminosità 55%, RGB verde e verifica degli attributi HA | Superato sui tre viewport |
| Cover | Posizione 40% con verifica dello stato restituito da HA | Superato sui tre viewport |
| Clima | Target 22 °C con verifica dello stato HA | Superato sui tre viewport; non provata ogni combinazione di modalità/preset |
| Media e vacuum | Volume 30%, avvio aspirapolvere simulato e ripristino degli stati catturati | Superato sui tre viewport |
| Camere | Anteprime statiche, caricamento dopo scroll, popup e guardia anche con STREAM dichiarato erroneamente | Superato; nessuna prova di video reale |
| Altre card | Rendering Demo di calendario, stanza/gruppo, elettrodomestico, meteo, presenza e gauge; tipi e domini del catalogo validati nel backend | Superato per rendering/validazione; presenza solo lettura |
| Popup | Dispositivo, sezione, dettagli nativi, Escape e ritorno focus | Superato; tastierino/PIN non azionato |
| Studio | Catalogo, modifica titolo, salvataggio su pagina temporanea, reload, annulla/ripeti e chiusura senza salvataggio | Superato; conflitto di revisione rifiutato dal server |
| Scheduler avanzato | Creazione da UI, esecuzione all'orario locale con browser chiuso, rimozione del solo programma di test | Superato, evento server reale |
| Scheduler precedente | Apertura, nome accessibile, form e validazione di una bozza senza salvarla | Superato; non sovrascritti helper esistenti |
| Scheduler — logica | Alba/tramonto, condizioni, proprietario attivo/amministratore, offline, deduplicazione, valori e prima attivazione scene | 17 test backend complessivi superati; questi casi sono isolati in memoria |
| Azioni rapide | Creazione, esecuzione su booleano simulato, feedback e rimozione dell'azione creata | Superato, browser + HA reale |
| Energia | Quattro indicatori, risposta dello storico Recorder, tariffa 0,28 €/kWh, contatori distinti, conversioni unità e renderer nativo | Superato; stime della sola componente variabile |
| Preferiti | Aggiunta, salvataggio server, reload e ripristino dell'elenco iniziale | Superato sui tre viewport |
| Layout personali | Apertura editor; salvataggio/reset, isolamento fra utenti, revisioni e guasti del disco nei test backend | Superato con livello misto UI/isolato; nessuna sessione reale con secondo account |
| Permessi | Decorator amministratore reali di 11 comandi; divieto di card Lovelace personali per non-admin; UI non-admin con iniezione locale | Superato in isolamento; non equivale a login reale non-admin |
| Backup | Download JSON reale, contenuto confrontato con server, rifiuto import invalido senza modifica dei dati | Superato; import valido e programmi importati disattivati verificati in memoria |
| Stanze e pagine | Pagine temporanee, layout salvato, raggruppamento per piano, CRUD backend, generatore idempotente che preserva Home | Superato; generazione da aree verificata in memoria, poiché le aree reali del lab erano prive di entità assegnate |
| Aspetto/dispositivo | Preferenze persistenti, profilo tablet a parete, navigazione visibile e target da almeno 44 px | Superato sui tre viewport |
| Segnalazioni/ricerca | Batteria 5%, offline simulato, ricerca e focus alla chiusura | Superato con ripristino finale |
| Errori e fallback | Guasto servizio iniettato, messaggio e riabilitazione controllo, fallimento creazione camera senza apertura video | Superato; iniezione locale dichiarata |
| Pacchetto preview | Build Docker/Python, compilazione, ZIP e inventario dei 12 file attesi | Superato; nessuna installazione Marketplace/HACS effettuata |

## Temi e verifica grafica

| Tema | Chiaro desktop/tablet/phone | Scuro desktop/tablet/phone | Raggio effettivo card |
|---|---|---|---|
| HKI Air | Superato / Superato / Superato | Superato / Superato / Superato | 30 px |
| HKI Obsidian | Superato / Superato / Superato | Superato / Superato / Superato | 24 px |
| HKI Glass | Superato / Superato / Superato | Superato / Superato / Superato | 32 px |

Il cambio avviene dal profilo nativo HA e il tema iniziale viene ripristinato. I test verificano colore ereditato, superficie, raggio HKI, raggio dei `ha-card` interni e assenza di overflow. Sono stati ispezionati anche screenshot desktop/tablet e la matrice automatica smartphone. Bubble è esclusa dall'imposizione del raggio interno: mantiene il proprio disegno. Le anteprime camera fuori viewport sono state verificate dopo lo scorrimento, per distinguere il caricamento differito da immagini mancanti.

Il superamento grafico non rappresenta una certificazione WCAG delle card esterne: i loro risultati di accessibilità rimangono separati e visibili.

## Bug corretti e regressioni

| ID | Difetto osservato o individuato nel codice | Correzione e verifica |
|---|---|---|
| HKI-01 | Le camere Demo dichiarano STREAM ma non forniscono una sorgente video; la sola guardia della revisione 36 lasciava ricomparire `start_stream_failed` | Backend identifica le camere della demo ufficiale in ogni vista; frontend usa anteprime statiche e non mostra lo stato ingannevole “in trasmissione”. Verifica browser, anteprime e log HA |
| HKI-02 | In caso di errore del renderer, il fallback di una camera statica poteva ancora aprire i dettagli/video | Fallback disabilitato e handler protetto. Regressione con creazione card forzata in errore: zero eventi dettagli |
| HKI-03 | Dialoghi Scheduler precedente/editor legacy senza nome accessibile | Riutilizzata la factory dei dialoghi con titolo associato; test di nome, Escape e form superati |
| HKI-04 | Nomi dei campi select includevano tutte le opzioni; alcuni filtri e input backup erano privi di etichetta | `aria-labelledby` sul testo del campo e nomi espliciti ai filtri. Audit dei 13 pannelli HKI superato su tutti i viewport |
| HKI-05 | La vista panel HA propagava raggio zero alle card interne, pur mostrando corretto il tema esterno HKI | Ripristinata l'ereditarietà del raggio nei contenitori delle card e nelle anteprime Studio. Prima osservati 0 px; dopo 24/30/32 px effettivi |
| HKI-06 | Energia caricava ApexCharts anche selezionando esplicitamente il renderer nativo | ApexCharts limitata alle scelte auto/apex; regressione verifica `hui-history-graph-card` con dipendenza installata |
| HKI-07 | Scheduler accettava percentuali frazionarie che venivano troncate durante l'esecuzione | Validazione coerente con le azioni rapide: luminosità/posizione devono essere intere; test di rifiuto di 12,5 superato |
| HKI-08 | Scheduler saltava una scena mai attivata perché il suo stato era `unknown` | Eccezione consentita alle sole scene; unavailable e condizioni restano protetti. Test prima fallito, poi superato |
| LAB-09 | Bubble interrogava un registro opzionale assente, generando un 404 console | Creato un mapping vuoto solo nel file mancante; installer aggiornato senza sovrascrivere moduli esistenti. Verifica finale separata dei tre viewport |

Corretti anche due problemi della strumentazione: bloccare i service worker provocava un errore del frontend HA, quindi ora sono consentiti con bypass della cache di rete; il modulo HKI viene acquisito da HA e confrontato tramite hash. Questi errori della fixture non sono stati attribuiti al prodotto.

## Errori JavaScript, console e rete

Nelle ultime ripetizioni mirate sui tre viewport non risultano errori JavaScript/console o risposte HTTP di errore; nei log HA successivi alla correzione non ricompare l'errore di streaming Demo. Il 404 del registro opzionale Bubble è stato verificato prima e dopo la creazione del file mancante.

In una ripetizione intermedia dei temi tablet è stato catturato un singolo `Failed to fetch dynamically imported module` relativo al chunk nativo HA `94582.82e092e473af3173.js`. Il rendering e le verifiche dei temi erano passati; non sono stati rilevati HTTP 4xx/5xx associati. Il problema **non è stato riprodotto** nella successiva ripetizione mirata dei sei temi tablet. Resta un'osservazione intermittente da monitorare; non viene dichiarato corretto da una modifica HKI né viene eliminato dalle evidenze storiche.

## Accessibilità ancora fallita

**Blocco Beta: 31 pulsanti senza nome accessibile nei componenti Mushroom 5.4.0**, su desktop, tablet e smartphone. Comprendono controlli temperatura, cover, luci e aspirapolvere. Il controllo integrato resta fallito e restituisce codice di uscita non zero. Nei sei temi l'audit segnala inoltre contrasto insufficiente di alcuni valori temperatura Mushroom, soprattutto Air chiaro/scuro e Obsidian chiaro.

I bundle esterni non sono stati modificati e i problemi non sono stati mascherati con `aria-hidden`, esclusioni globali o aspettative di fallimento. Occorre risolvere la compatibilità/accessibilità del renderer esterno o scegliere un renderer che superi l'audit, quindi ripetere questi controlli prima di approvare Beta 1.0. L'audit automatico dei pannelli proprietari HKI non presenta violazioni serie/critiche nei casi esercitati; non sostituisce un collaudo manuale con screen reader.

## Prestazioni osservate

| Metrica Demo | Desktop | Tablet | Smartphone |
|---|---:|---:|---:|
| Card pronte, misura locale | 1.149 ms | 1.108 ms | 1.367 ms |
| LCP osservato | 1.100 ms | 1.068 ms | 392 ms |
| CLS | 0,041 | 0,068 | 0,023 |
| Long task: massimo | 125 ms | 102 ms | 125 ms |
| Nodi DOM HKI prima/dopo 5 aperture | 454 / 454 | 454 / 454 | 454 / 454 |
| Riferimenti a card gestite prima/dopo | 24 / 24 | 24 / 24 | 24 / 24 |

Il budget locale di 10 s per la Demo pronta è rispettato. Non è stato applicato throttling CPU/rete; sono misure di questo PC, non prestazioni di dispositivi reali o percentili statistici. La stabilità dei riferimenti verificata non dimostra l'assenza di ogni possibile perdita di memoria nelle dipendenze.

## Prove non eseguite e limiti

- Nessun dispositivo fisico, stream RTSP/WebRTC reale, PIN/codice allarme o sblocco serrature.
- Nessuna importazione valida che sostituisca gli archivi live: ripristino positivo e guasti del disco sono stati verificati con store in memoria.
- Nessuna sessione reale con secondo utente/non-admin, né sincronizzazione simultanea tra browser di utenti diversi.
- Nessun evento astronomico reale atteso fino ad alba/tramonto, né cambio DST reale: eseguiti i casi backend con trigger/ora simulati.
- Il generatore da stanze non è stato eseguito su aree live con dispositivi assegnati; la logica è stata testata in isolamento senza alterare registri HA esistenti.
- Non provate tutte le permutazioni di preset/fan/HVAC, ogni combinazione drag-and-drop o ogni card Lovelace arbitraria. Drag touch reale, screen reader, Safari, Firefox e hardware mobile non collaudati.
- Non eseguiti installazione/disinstallazione reale del pacchetto in una seconda istanza HA, submission HACS/Marketplace, aggiornamento da installazioni di produzione o test prolungato di giorni.

## Conservazione dei dati ed evidenze

I sorgenti runtime modificati sono stati copiati preventivamente in `lab/runtime/lab-backup/collaudo-*`. Non sono stati sostituiti configuration.yaml, dashboard YAML, database, credenziali o archivi dell'utente. Le pagine/azioni/programmi creati dai test sono stati rimossi usando i loro ID; due pagine lasciate dai timeout iniziali sono state recuperate con verifica ID+nome. Il journal consente lo stesso recupero nelle esecuzioni future. Gli eventi di prova restano normalmente nel Recorder; i riavvii possono reimpostare stati transitori delle entità Demo.

La verifica finale trova **zero pagine, azioni rapide o programmi di collaudo residui** e un journal vuoto. Le scritture agli store effettuate tramite API durante i test hanno preservato i dati preesistenti; non è stato eseguito un ripristino degli archivi live.

Gli esiti dettagliati e i comandi ripetibili sono in [lab/tests/README.md](lab/tests/README.md). Evidenze locali:

- [Matrice completa — JSON](lab/test-results/results.json) e [report HTML](lab/playwright-report/index.html).
- [Ripetizione funzionale tablet](lab/test-results/retest-tablet/results.json).
- [Ripetizione temi/dipendenze dopo il fix Bubble](lab/test-results/retest-dependencies/results.json).
- [Ripetizione mirata del modulo nativo HA su tablet](lab/test-results/retest-ha-module/results.json).
- [Ultima baseline frontend/backend](lab/test-results/backend-final.txt).
- [Evidenza riassuntiva versionata](TEST_EVIDENCE_R36.json).
- Screenshot e audit sono negli allegati dei report. I file grezzi, i profili e il pacchetto preview in `lab/dist` sono esclusi da Git.

Per ripetere il collaudo, da `lab`: `npm ci`, `npm run test:login` con accesso manuale, `powershell -NoProfile -ExecutionPolicy Bypass -File .\Test-Beta.ps1 -Browser`. Per un modulo HKI già in cache serve una ricarica completa anche nel browser usato normalmente. Nessun branch originale è stato avanzato e nessun contenuto è stato inviato al remoto.
