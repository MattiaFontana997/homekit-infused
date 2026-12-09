# Collaudo HKI Alpha 0.9 — revisione 36, preparazione Beta 1.0

**8 dicembre 2026, Europe/Rome. Collaudo per Beta 1.0 superato nel perimetro del renderer HKI accessibile predefinito**, su HA 2026.12.0 e dispositivi simulati in Chromium. Mushroom opzionale rimane non conforme e non è inclusa nell'approvazione di accessibilità. Nessuna pubblicazione o push eseguito.

## Verifica finale del 9 dicembre 2026 — risorsa JavaScript 37

Il correttivo successivo al commit `68779e3` mantiene il renderer HKI accessibile predefinito e Mushroom opzionale. La risorsa è ora `?v=37`, anche nella configurazione YAML di laboratorio e nelle istruzioni del pacchetto. Il modulo espone `resourceRevision = 37`; il test storage aggiorna la risorsa esistente tramite API HA senza duplicarla e controlla la classe realmente eseguita, senza intercettare il modulo. La configurazione del laboratorio principale è stata aggiornata modificando soltanto quella URL, con backup preventivo.

`Start-Install-Lab.ps1` ricostruisce sempre dai sorgenti correnti con Python dell'immagine HA fissata e rete disabilitata. `package-files.json` definisce dieci file gestiti; `package-manifest.json` registra revisione e SHA-256. Pacchetto e installazione sono confrontati con tutti i sorgenti, non solo il frontend. Un cambiamento dei sorgenti durante l'aggiornamento fa fallire la verifica. `-VerifyOnly` controlla senza scrivere né riavviare. I file precedenti sono salvati in `isolated-r36/lab-backup/install-*`; errori comportano rollback dei soli file gestiti. La configurazione iniziale viene creata solo se assente. `.storage`, account, dashboard e database non vengono copiati o sostituiti dall'installer; la URL della risorsa storage viene aggiornata separatamente tramite API durante la verifica.

La diagnostica è ora bloccante in tutti i contesti: qualsiasi errore JavaScript non gestito, `console.error`, HTTP >=400 o guasto di rete inatteso fa fallire il test, compresi frontend HA e dipendenze esterne. Rimossa la precedente condizione limitata agli errori del file HKI. Non ci sono HTTP o percorsi ignorati. Sono ammesse e registrate separatamente solo cancellazioni `ERR_ABORTED` della vecchia pagina nella finestra di navigazione esplicita, oppure durante la chiusura del contesto. Un errore del nuovo documento o un abort senza quella causa resta bloccante; nessuna eccezione è applicata agli errori JavaScript/console o HTTP.

| Verifica ripetuta | Superati | Falliti | Saltati |
|---|---:|---:|---:|
| Matrice Playwright completa, tre viewport | 79 | 0 | 2 |
| Suite isolata completa, risorsa 37 e due account reali | 3 | 0 | 0 |
| Gate diagnostico: prove negative, anche in Chromium reale | 7 | 0 | 0 |
| Aggiornamento reale, rifiuto file obsoleti e idempotenza | 1 | 0 | 0 |
| Backend, oltre agli smoke frontend/configurazione HA | 18 | 0 | 0 |

Tema nativo: sei controlli Demo e 28 audit dei pannelli superati. Nelle esecuzioni finali non risultano errori JS/console, HTTP o rete inattesi. Le due ripetizioni Scheduler saltate e il perimetro di accessibilità Mushroom restano quelli descritti sotto. Il test negativo del gate provoca intenzionalmente errori JS/console e HTTP 503 in un browser senza profili HA e verifica che siano rifiutati.

Verificata inoltre la cache su entrambe le istanze, usando i profili autenticati senza intercettare richieste, cancellare/disabilitare cache o ricaricare automaticamente: URL registrate `v=37`, byte serviti e classe eseguita corrispondono al sorgente al primo caricamento. Risultato: [resource-version.json](lab/test-results/beta-r37/resource-version.json), due verifiche superate.

La prova reale dell'installer altera soltanto un file installato e un artefatto generato: `-VerifyOnly` rifiuta il pacchetto obsoleto e l'aggiornamento ricostruisce entrambi dai sorgenti. Preservati nove file protetti, inclusi tutti gli archivi Lovelace, identità/ruoli/credenziali e **1.143 righe Recorder preesistenti**. La seconda esecuzione non cambia file del pacchetto né riavvia il container. Le normali nuove scritture HA nel database restano possibili: non si dichiara identità binaria del database in esecuzione. Nessun contenuto o hash di credenziali viene salvato nelle evidenze; i confronti sensibili producono solo esiti booleani.

Conservata la prima esecuzione isolata (2 superati, 1 fallito): due chunk nativi cancellati durante navigazione erano classificati come guasti inattesi. Corretto il riconoscimento della sola finestra della vecchia pagina e ripetuti tutti e tre i test isolati, oltre ai sette controlli del gate. Le prime prove dell'installer hanno inoltre rilevato incompatibilità di `Get-FileHash` nel processo figlio e risoluzione dei percorsi .NET rispetto alla directory di avvio: ora usa SHA-256 .NET e percorsi assoluti. Non sono stati provocati guasti disco o un riavvio fallito sul database live; il rollback in quei casi è stato ispezionato nel codice, non dichiarato testato in esecuzione.

Evidenze correnti: [matrice](lab/test-results/beta-r37/browser/results.json), [isolata](lab/test-results/beta-r37/install-final/results.json), [tema nativo](lab/test-results/beta-r37/native-theme.json), [aggiornamento](lab/test-results/beta-r37/installer-update.json), [gate](lab/test-results/beta-r37/diagnostics.txt), [backend](lab/test-results/beta-r37/backend.txt). [TEST_EVIDENCE_R36.json](TEST_EVIDENCE_R36.json) conserva i risultati versionati e il riferimento al collaudo precedente. Le sezioni seguenti documentano lo storico dell'8 dicembre; i numeri e gli hash correnti sono quelli del correttivo 37.

## Ambiente e conservazione dei dati

Branch `codex/hki-alpha09-r36-collaudo`, base originale `dev/ha-2026-docker` a `f3cc7ed09bb980fd3cf8e2472f352d0beb406ba2`, invariata. Nessun push. HA Docker 2026.12.0, Python 3.14; Chrome 158.0.8127.88, Playwright 1.58.2 e axe 4.11.1. Desktop 1440×1000, tablet 820×1180 e smartphone 390×844; tablet e smartphone della matrice principale usano touch e modalità mobile simulati. Nessun dispositivo fisico comandato.

Il laboratorio principale è su localhost:8124; la seconda istanza `hki-beta-install-r36` su localhost:8125 monta soltanto `lab/isolated-r36` e non copia autenticazione, database o configurazione dalla prima. Il prodotto eseguito è il frontend indipendente `lab/seed/www/hki-lab-card.js` e l'integrazione `lab/seed/custom_components/hki_lab`. I sorgenti storici HKI 5 non sono stati modificati né dichiarati compatibili.

I sorgenti runtime sostituiti sono stati salvati preventivamente in `lab/runtime/lab-backup/beta-a11y-*`. Configurazioni, database e archivi utente esistenti non sono stati sostituiti. Profili autenticati in `%TEMP%`, fuori dal repository. Nessuna password, token, storageState, HAR, video o trace versionata. Screenshot, pacchetti e risultati grezzi restano esclusi da Git. Gli eventi di collaudo restano normalmente nel Recorder.

## Correzioni per la Beta

| Problema | Correzione e verifica |
|---|---|
| 31 pulsanti Mushroom senza nome | Automatico usa ora HKI accessibile: HTML semantico, pulsanti nominati, slider/select etichettati e gruppi associati all'entità. Mushroom rimane esplicita, contrassegnata come accessibilità limitata. Audit integrale e comandi reali sulle sole entità Demo |
| Temperature con contrasto insufficiente | Variabili ufficiali Mushroom e HA per riscaldamento/raffrescamento nei tre temi, distinte per chiaro/scuro. Nessuna violazione `color-contrast` nei 18 audit Mushroom |
| Testo delle anteprime camera troppo chiaro | Variabili ufficiali HA per superficie e testo del footer nei tre temi HKI; card native incluse nell'audit |
| Riferimenti persistenti nei popup | Tracciamento delle card create dal popup e rilascio dei soli riferimenti corrispondenti. Cinque aperture/chiusure, Escape e array invariati |
| ApexCharts implicita per energia | Automatico usa lo storico nativo HA; ApexCharts resta esplicita e opzionale. Verificato renderer nativo anche con dipendenza installata |
| Selettore del titolo ambiguo | Fixture usa il primo titolo principale della dashboard, distinto da quello del grafico energia |
| Gara nella pulizia delle pagine temporanee | Il test lascia la pagina prima di eliminarla e confronta i dati originali |
| Richiesta del modulo interrotta al teardown | Fixture acquisisce prima i byte reali serviti da HA, attende i route handler e confronta l'hash della classe caricata con il sorgente. Nessun retry automatico |
| Contrasto con tema HA predefinito | Testo dei pulsanti e stati selezionati usa `primary-text-color`; pulsanti Salva usano colori nativi invertiti. Footer camera eredita le variabili HA con fallback leggibile; messaggi di errore mescolano il colore errore con il testo del tema. Nessun bundle HA modificato |

Restano incluse le correzioni del primo collaudo: guardia DemoCamera con STREAM ingannevole, fallback statico, nomi dei dialoghi e campi, raggi delle card native, percentuali intere e prima attivazione delle scene.

## Accessibilità: risultati distinti

Il percorso automatico usa il renderer alternativo. Gli audit comprendono card HA e dipendenze annidate: nessuna esclusione globale, modifica ai bundle o `aria-hidden` aggiunto per nascondere problemi.

**Mushroom 5.4.0 opzionale rimane non conforme:** 31 pulsanti senza nome in ciascuno dei sei abbinamenti tema/modalità, sui tre viewport. Il contrasto è corretto. Il test di compatibilità positivo verifica il contrasto e registra integralmente i difetti; non certifica Mushroom. Gli allegati hanno `conformant: false`. Il gate separato `check-optional-a11y.cjs` restituisce **exit code 1**, con 18 audit non conformi. Un'eventuale futura approvazione riguarda il renderer accessibile predefinito e non può essere estesa a Mushroom. L'audit automatico non sostituisce un collaudo con screen reader.

## Suite e copertura effettiva

Baseline frontend, configurazione HA e smoke backend superati. **18/18 regressioni backend isolate superate**, con validatori/decorator HA reali e store/servizi in memoria: renderer, limiti, conflitti, isolamento utenti, errori disco, backup, Scheduler, alba/tramonto e condizioni.

La matrice principale contiene **81 scenari: 79 superati, 0 falliti, 2 saltati**, nell'ultima esecuzione completa `beta-release` (8,8 minuti), successiva a tutte le correzioni del prodotto. Le due ripetizioni Scheduler a browser chiuso su tablet/smartphone sono saltate: evento reale eseguito su desktop, interfaccia sui tre viewport. La suite isolata è stata ripetuta integralmente: **3/3 superati**, in `beta-install-verified` (24,8 secondi). Totale browser: **82 superati, 0 falliti, 2 saltati**, senza retry automatici.

| Profilo | Superati | Falliti | Saltati |
|---|---:|---:|---:|
| Desktop | 27 | 0 | 0 |
| Tablet | 26 | 0 | 1 |
| Smartphone | 26 | 0 | 1 |
| Istanza isolata / due account reali | 3 | 0 | 0 |

Cronologia conservata separatamente: `beta-final` (78 scenari: 72 superati, 4 falliti, 2 saltati; selettore ambiguo e navigazione di cleanup), `beta-complete` (81 scenari: 78 superati, 1 errore di teardown della fixture, 2 saltati). Nessuna somma di ripetizioni mirate viene usata per dichiarare verde la suite completa.

La successiva `beta-confirmed` ha superato 79 scenari con 2 saltati, prima delle correzioni aggiuntive per il tema HA predefinito. In quella esecuzione è stato registrato un errore intermittente di importazione del chunk nativo HA `19141.d62cc21c7c1f1d6e.js`, senza HTTP 4xx/5xx associato. L'osservazione resta conservata e non viene dichiarata corretta da una modifica HKI.

| Area | Livello esercitato |
|---|---|
| Card e aggiornamento stato | Toggle, luminosità, RGB, posizione cover, target clima, volume e aspirapolvere Demo; ripristino degli stati catturati |
| Editor e popup | Catalogo, modifica titolo, salvataggio, reload, annulla/ripeti, conflitto revisione, Escape e rilascio riferimenti |
| Scheduler e azioni rapide | Creazione UI, azione reale su booleano simulato, evento server a browser chiuso, rimozione dei soli record creati |
| Energia | Storico Recorder, indicatori, tariffa 0,28 €/kWh, contatori distinti e renderer nativo |
| Preferiti | Aggiunta UI, salvataggio server, reload e ripristino nell'account amministratore |
| Layout personali e permessi | Due sessioni realmente autenticate, amministratore e «HKI Collaudo» non amministratore: salvataggio UI e reload sui tre formati, preferiti/layout isolati, Home condivisa preservata, cinque rifiuti server verificati |
| Backup | Download JSON reale e rifiuto import invalido; import valido soltanto in memoria |
| Camere | Snapshot dopo scroll, popup, fallback e zero richieste streaming Demo; nessun RTSP/WebRTC reale |
| Stanze live | Due nuove aree, quattro entità Demo assegnate, generazione UI, contenuto pagine, idempotenza e Home preservata |
| Aspetto e resilienza | Preferenze persistenti, target touch, ricerca/focus, batterie/offline simulati, errori servizi con ripristino |
| Temi HKI | Air, Obsidian, Glass chiari/scuri sui tre viewport; raggi effettivi 30/24/32 px, overflow e audit delle card annidate |
| Tema predefinito HA | Sei verifiche Demo senza overflow o violazioni serie/critiche, più 14 pannelli desktop in chiaro e scuro: 28 audit superati |

Stanze: `light.bed_light`, `cover.living_room_window`, `climate.hvac`, `sensor.outside_humidity`, con verifica `platform: demo`. HA 2026.12 richiede un nome esplicito per l'override dell'area dell'entità: nomi e aree originali sono catturati e ripristinati. Pagine e aree sono eliminate usando gli ID creati dalla prova. Il journal consente il recupero dei soli dati posseduti dal test.

## Dipendenze esterne

Verificati release e digest pubblici, senza modificare o aggiornare i bundle installati. Mushroom 5.4.0, Bubble 3.4.3, Button Card 7.1.1 e Advanced Camera 8.2.0 corrispondono ai digest ufficiali acquisiti; nessuna release stabile successiva individuata durante la verifica. L'hash Advanced Camera riguarda l'entrypoint, non una verifica indipendente di ogni chunk dello ZIP. Inventario e fonti: [dependencies-r36.json](lab/tests/dependencies-r36.json).

Per ApexCharts la [pagina ufficiale v2.2.4](https://github.com/RomRider/apexcharts-card/releases/tag/v2.2.4) mostra progetto archiviato, mentre l'API `latest` restituisce 2.2.3 e il dettaglio API 2.2.4 restituisce 404. Il bundle esistente è conservato identico; non viene dichiarato nuovamente verificato rispetto a un digest ufficiale assente. Automatico usa HA nativo. Valutata anche la [release Mushroom 5.4.0](https://github.com/piitaya/lovelace-mushroom/releases/tag/v5.4.0): il bundle corrente non risolve i nomi dei pulsanti; adottata l'alternativa accessibile senza patch fragili nello Shadow DOM della dipendenza. Verificata nuovamente l'invarianza degli hash di tutti e cinque i bundle.

## Installazione isolata e autenticazione reale

L'utente ha completato manualmente onboarding, creazione account e accessi. Verificati ID utente distinti e `is_admin: false` nella vera sessione «HKI Collaudo»; nessuna iniezione dell'identità in questa prova. Il test modifica preferiti e titolo di una sezione del layout personale ai tre formati, verifica persistenza dopo reload e mancata modifica dei dati dell'amministratore, quindi ripristina preferiti e sezioni personali originali. I salvataggi/reset incrementano normalmente la revisione dello store personale.

Eseguiti nella seconda istanza Docker: aggiunta dell'integrazione dal config flow nativo, registrazione della risorsa in storage, scelta HKI Lab fra le dashboard Community, creazione dashboard, assegnazione di due entità Demo a un'area e generazione guidata della casa. Le ripetizioni verificano il rifiuto dell'integrazione duplicata, l'assenza di pagine duplicate e la conservazione della Home già creata. Dashboard e area di questa istanza di prova sono mantenute per rieseguire la suite.

Tracciabilità: `beta-install-attempt4` registra la prima integrazione creata; `attempt5` registra la dashboard creata e raggiunge la generazione della Home, prima di fallire su un'aspettativa errata della suite (`hki-lab` anziché il corretto `custom:hki-lab`). Non sono dichiarati verdi quei tentativi: la suite completa finale è tutta superata. Corretti anche locale esplicito, selettori dei contenuti slotted dei dialoghi nativi e nome dell'opzione del tema predefinito «Home Assistant». Nessun bundle HA modificato.

## Prestazioni e diagnostica finale

| Metrica Demo locale | Desktop | Tablet | Smartphone |
|---|---:|---:|---:|
| Card pronte | 1.025 ms | 973 ms | 966 ms |
| CLS | 0 | 0 | 0 |
| Long task massimo | 103 ms | 81 ms | 94 ms |
| Nodi DOM prima/dopo 5 aperture | 906/906 | 906/906 | 906/906 |
| Riferimenti card gestite prima/dopo | 9/9 | 9/9 | 9/9 |

Nessun errore JavaScript/console o HTTP 4xx/5xx nei tre profili dell'ultima suite completa. L'errore intermittente del chunk HA osservato in `beta-confirmed` non è ricomparso; rimane nella cronologia. Misure di questo PC, senza throttling, non percentili di hardware mobile. Il controllo finale trova zero pagine, aree, azioni o programmi temporanei residui nel laboratorio principale e journal vuoto. Le assegnazioni/nominativi delle entità Demo usate nelle aree principali sono ripristinati.

## Prove non eseguite e limiti

- Non provati dispositivi fisici, PIN, streaming reale, screen reader, Safari/Firefox, hardware mobile, aggiornamento da produzione, submission HACS/Marketplace e stabilità di più giorni. Eventi astronomici/DST e ripristino positivo degli archivi coperti in memoria.
- Non provate tutte le permutazioni di preset/fan/HVAC, ogni combinazione drag-and-drop o ogni card Lovelace arbitraria. Le prove di backup positivo non sostituiscono un ripristino completo dell'istanza HA.

## Evidenze e ripetibilità

[TEST_EVIDENCE_R36.json](TEST_EVIDENCE_R36.json) distingue superati, falliti, saltati e non eseguiti. Comandi, autenticazione e recupero: [lab/tests/README.md](lab/tests/README.md). Report finali: [matrice completa](lab/test-results/beta-release/results.json), [installazione e account](lab/test-results/beta-install-verified/results.json), [tema nativo e pannelli](lab/test-results/native-final-verified/native-theme.json), [backend](lab/test-results/backend-beta-final.txt). I report grezzi conservano screenshot, audit e tentativi precedenti, senza frame WebSocket o credenziali; sono esclusi da Git.

## File inclusi nel commit locale

- [TEST_EVIDENCE_R36.json](TEST_EVIDENCE_R36.json)
- [TEST_REPORT.md](TEST_REPORT.md)
- [lab/.gitignore](lab/.gitignore)
- [lab/README.md](lab/README.md)
- [lab/Start-Install-Lab.ps1](lab/Start-Install-Lab.ps1)
- [lab/compose.beta-install.yaml](lab/compose.beta-install.yaml)
- [lab/package.json](lab/package.json)
- [lab/playwright.config.cjs](lab/playwright.config.cjs)
- [lab/playwright.install.config.cjs](lab/playwright.install.config.cjs)
- [lab/seed/custom_components/hki_lab/__init__.py](lab/seed/custom_components/hki_lab/__init__.py)
- [lab/seed/themes/hki-air.yaml](lab/seed/themes/hki-air.yaml)
- [lab/seed/themes/hki-glass.yaml](lab/seed/themes/hki-glass.yaml)
- [lab/seed/themes/hki-obsidian.yaml](lab/seed/themes/hki-obsidian.yaml)
- [lab/seed/www/hki-lab-card.js](lab/seed/www/hki-lab-card.js)
- [lab/tests/README.md](lab/tests/README.md)
- [lab/tests/backend_test.py](lab/tests/backend_test.py)
- [lab/tests/browser/a11y-renderers.spec.cjs](lab/tests/browser/a11y-renderers.spec.cjs)
- [lab/tests/browser/fixtures.cjs](lab/tests/browser/fixtures.cjs)
- [lab/tests/browser/functional.spec.cjs](lab/tests/browser/functional.spec.cjs)
- [lab/tests/browser/hki.spec.cjs](lab/tests/browser/hki.spec.cjs)
- [lab/tests/browser/rooms-live.spec.cjs](lab/tests/browser/rooms-live.spec.cjs)
- [lab/tests/browser/scheduler.spec.cjs](lab/tests/browser/scheduler.spec.cjs)
- [lab/tests/browser/theme-helpers.cjs](lab/tests/browser/theme-helpers.cjs)
- [lab/tests/check-native-theme.cjs](lab/tests/check-native-theme.cjs)
- [lab/tests/check-optional-a11y.cjs](lab/tests/check-optional-a11y.cjs)
- [lab/tests/collect-evidence.cjs](lab/tests/collect-evidence.cjs)
- [lab/tests/dependencies-r36.json](lab/tests/dependencies-r36.json)
- [lab/tests/failure-reporter.cjs](lab/tests/failure-reporter.cjs)
- [lab/tests/ha-session.cjs](lab/tests/ha-session.cjs)
- [lab/tests/install-browser/00-install.spec.cjs](lab/tests/install-browser/00-install.spec.cjs)
- [lab/tests/install-browser/accounts.spec.cjs](lab/tests/install-browser/accounts.spec.cjs)
- [lab/tests/login-install.cjs](lab/tests/login-install.cjs)
- [lab/tests/owned-data.cjs](lab/tests/owned-data.cjs)
- [lab/tests/prepare-member.cjs](lab/tests/prepare-member.cjs)
- [lab/tests/recover-owned-data.cjs](lab/tests/recover-owned-data.cjs)
- [lab/tests/ui-smoke.cjs](lab/tests/ui-smoke.cjs)

## File del correttivo 37

- [TEST_EVIDENCE_R36.json](TEST_EVIDENCE_R36.json)
- [TEST_REPORT.md](TEST_REPORT.md)
- [lab/Build-Marketplace.py](lab/Build-Marketplace.py)
- [lab/README.md](lab/README.md)
- [lab/Start-Install-Lab.ps1](lab/Start-Install-Lab.ps1)
- [lab/package-files.json](lab/package-files.json)
- [lab/package.json](lab/package.json)
- [lab/seed/configuration.yaml](lab/seed/configuration.yaml)
- [lab/seed/www/hki-lab-card.js](lab/seed/www/hki-lab-card.js)
- [lab/tests/README.md](lab/tests/README.md)
- [lab/tests/browser-diagnostics.cjs](lab/tests/browser-diagnostics.cjs)
- [lab/tests/browser/fixtures.cjs](lab/tests/browser/fixtures.cjs)
- [lab/tests/browser/scheduler.spec.cjs](lab/tests/browser/scheduler.spec.cjs)
- [lab/tests/check-native-theme.cjs](lab/tests/check-native-theme.cjs)
- [lab/tests/check-resource-version.cjs](lab/tests/check-resource-version.cjs)
- [lab/tests/collect-evidence.cjs](lab/tests/collect-evidence.cjs)
- [lab/tests/diagnostics.test.cjs](lab/tests/diagnostics.test.cjs)
- [lab/tests/ha-session.cjs](lab/tests/ha-session.cjs)
- [lab/tests/install-browser/00-install.spec.cjs](lab/tests/install-browser/00-install.spec.cjs)
- [lab/tests/install-browser/accounts.spec.cjs](lab/tests/install-browser/accounts.spec.cjs)
- [lab/tests/installer-update.test.cjs](lab/tests/installer-update.test.cjs)
- [lab/tests/package-state.cjs](lab/tests/package-state.cjs)
- [lab/tests/ui-smoke.cjs](lab/tests/ui-smoke.cjs)
