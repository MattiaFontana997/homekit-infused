# Collaudo HKI Alpha 0.9 / revisione 36

La suite usa Home Assistant già avviato su `http://localhost:8124`, esclusivamente nel laboratorio locale con entità simulate. Non avvia HA, non installa integrazioni e non sostituisce configurazioni. Il frontend e il backend runtime devono corrispondere ai file di `lab/seed`; la fixture controlla l'hash della classe JavaScript realmente caricata.

## Preparazione

Da PowerShell, nella directory `lab`:

```powershell
npm ci
npm run test:login
```

Effettuare manualmente l'accesso nella finestra Chrome aperta da Playwright. La finestra si chiude dopo `LOGIN_OK`. Il profilo autenticato risiede in `%TEMP%\hki-playwright-auth-r36`, fuori dal repository. Non esportare `storageState`, token, HAR o trace. Non eseguire contemporaneamente due suite con lo stesso profilo.

Si usa il Chrome già installato. `HKI_BROWSER_CHANNEL` può selezionare un altro canale compatibile già presente; `HKI_AUTH_DIR` cambia la directory del profilo; `HKI_BASE_URL` indica l'origine locale, senza percorso. `HKI_HEADED=1` mostra il browser durante i test. La suite rifiuta host diversi da localhost/127.0.0.1.

## Esecuzione

```powershell
# Baseline frontend, configurazione HA e 18 regressioni backend isolate
powershell -NoProfile -ExecutionPolicy Bypass -File .\Test-Beta.ps1

# Tutti i test browser: desktop, tablet touch, smartphone touch
npm run test:browser

# Tema predefinito HA: chiaro/scuro ai tre formati, dopo la matrice principale
npm run test:native-theme

# Un singolo dispositivo o gruppo di test
npm run test:browser -- --project=phone
npm run test:browser -- quality

# Report HTML locale
npm run test:report
```

`Test-Beta.ps1 -Browser` esegue entrambe le suite. I test backend usano i moduli HA installati nel container ma archivi, utenti e servizi simulati in memoria: non modificano `.storage`.

`test-results/results.json` contiene gli esiti e le metriche; `playwright-report/index.html` contiene il report navigabile. Screenshot e allegati sono esclusi da Git. Gli audit salvano selettori e descrizioni, senza HTML delle immagini o URL con token. Le richieste HTTP sono registrate solo come percorso e stato; non vengono salvati header o frame WebSocket. Il report riassuntivo si legge con `node tests/summarize-results.cjs --details`.

`HKI_RESULTS_DIR` permette di conservare separatamente una ripetizione mirata, senza sovrascrivere il report completo. `node tests/collect-evidence.cjs` raccoglie metriche e risultati in `test-results/evidence.json`; accetta anche destinazione e percorso del JSON Playwright come primo e secondo argomento.

La verifica separata del tema predefinito usa Playwright e l'evento nativo HA `settheme`, senza sostituire colori o risultati dell'audit. Esegue sei controlli Demo (tre dimensioni × chiaro/scuro) e 14 pannelli desktop in entrambe le modalità; salva `native-theme.json` e ripristina il tema iniziale. I profili touch restano coperti dalla matrice principale. Anche qui i byte serviti da HA e la classe realmente caricata sono confrontati con il sorgente; una cache precedente blocca l'audit.

## Dati e ripristino

I test creano pagine con prefisso `Collaudo automatico`, azioni `Collaudo rapido` e programmi `Collaudo scheduler`; rimuovono soltanto gli ID creati durante il test. Le configurazioni dell'utente non vengono cancellate. Preferiti, preferenze locali e stati simulati modificati vengono catturati e ripristinati nei blocchi `finally`. Il Recorder conserva normalmente gli eventi generati dalle prove.

Un journal di soli ID e nomi dei dati temporanei viene conservato in `%TEMP%\hki-playwright-owned-r36.json`. Se il processo viene interrotto:

```powershell
npm run test:recover
```

Il recupero verifica sia ID sia nome prima di rimuovere un dato di collaudo; non cerca o cancella pagine per il solo prefisso. Dopo un'interruzione durante un cambio di stato/preferenza, controllare anche lo stato delle entità simulate e il tema: il journal recupera i record creati, non è un backup di HA.

## Interpretazione degli esiti

Il test `Accessibilità integrata Demo` controlla tutto il DOM HKI, comprese le card annidate. Il renderer automatico usa HKI accessibile e l'energia usa il grafico nativo HA. Mushroom rimane una scelta esplicita: il test separato di compatibilità verifica il contrasto nei sei temi e salva integralmente le violazioni, con `conformant: false` se presenti. Il suo esito positivo significa contrasto corretto e inventario dei difetti invariato, non conformità WCAG di Mushroom. I 31 pulsanti senza nome del bundle originale sono ancora visibili agli audit; nessuna esclusione, `aria-hidden` o modifica ai bundle è applicata. Bubble conserva il proprio disegno interno.

`node tests/check-optional-a11y.cjs test-results/evidence.json` applica anche il gate WCAG rigoroso al renderer opzionale: restituisce **exit code 1** finché Mushroom presenta violazioni serie/critiche. Questo risultato rimane distinto dal gate del renderer automatico accessibile.

Lo Scheduler a browser chiuso viene eseguito una volta su desktop; le due ripetizioni su tablet e smartphone sono esplicitamente saltate. Le prove UI dello Scheduler vengono invece eseguite su tutti i viewport. Alba/tramonto, condizioni, deduplicazione e proprietario non amministratore sono coperti nei test backend isolati. Il test permessi frontend nella matrice principale cambia soltanto la rappresentazione locale dell'utente; la suite isolata usa invece due profili realmente autenticati.

Il test `rooms-live` crea due aree live e assegna quattro entità della piattaforma Demo. HA 2026.12 richiede un nome esplicito per l'override dell'area dell'entità: nomi e aree originali vengono catturati e ripristinati. I record del journal includono queste sole informazioni di ripristino. Il test usa il generatore UI, controlla contenuti, idempotenza e conservazione della Home, quindi elimina soltanto aree e pagine create dalla prova.

## Installazione isolata e account reale

```powershell
# Ricostruisce sempre il pacchetto dai sorgenti correnti e aggiorna solo i file gestiti
powershell -NoProfile -ExecutionPolicy Bypass -File .\Start-Install-Lab.ps1
# Sola verifica di tutti i file installati, senza build o riavvio
powershell -NoProfile -ExecutionPolicy Bypass -File .\Start-Install-Lab.ps1 -VerifyOnly
node tests/login-install.cjs owner
node tests/prepare-member.cjs
node tests/login-install.cjs member
npm run test:install
```

L'istanza `hki-beta-install-r36` usa esclusivamente localhost:8125 e `lab/isolated-r36`, esclusa da Git. Non copia configurazione, database o autenticazione da localhost:8124. Onboarding e password sono manuali. Creare un amministratore e un utente «HKI Collaudo» senza ruolo amministratore; autenticare il secondo profilo quando richiesto. I profili sono in `%TEMP%\hki-install-r36-owner` e `%TEMP%\hki-install-r36-member`. Le finestre visibili usano le dimensioni native e 1280×720 per evitare pulsanti fuori schermo. Chiuderle prima di eseguire le suite, senza cancellare i profili.

La suite di installazione mantiene la dashboard creata come evidenza e può essere ripetuta: alla prima esecuzione verifica l'aggiunta dell'integrazione e la creazione guidata, alle successive la configurazione installata e il rifiuto dei duplicati. I dati personali temporanei vengono ripristinati; la seconda istanza non viene cancellata automaticamente.

## Aggiornamenti e gate rigorosi — risorsa 37

`package-files.json` elenca i dieci file gestiti. La build produce `package-manifest.json` con SHA-256 e revisione della risorsa; l'installer confronta sia il pacchetto sia l'installazione con i sorgenti correnti, anche al termine dell'aggiornamento. Non si fida di un `dist` precedente. Usa Python dell'immagine Docker fissata, con rete disabilitata e soli sorgenti montati in lettura: non richiede Python sul PC. L'immagine HA 2026.12.0 deve essere già disponibile localmente.

Gli aggiornamenti salvano i precedenti file gestiti in `isolated-r36/lab-backup/install-*`, non copiano autenticazione, `.storage`, configurazione o database e riavviano HA solo se cambiano file del pacchetto. In caso di errore ripristinano i file precedenti; se il riavvio era già stato tentato, provano a riavviare il pacchetto precedente. Un errore resta comunque un esito negativo. Le configurazioni iniziali vengono create soltanto se mancanti.

La URL attuale è `/hki_lab/static/hki-lab-card.js?v=37` (nel laboratorio YAML: `/local/hki-lab-card.js?v=37`). Per un'installazione storage già esistente aggiornare la risorsa HKI, senza aggiungerne una seconda. La suite isolata lo fa tramite API HA e controlla la URL registrata, i dieci file installati, i byte serviti e la classe realmente eseguita, senza intercettare il modulo. Non modifica direttamente gli archivi Lovelace su disco.

```powershell
npm run test:diagnostics
npm run test:installer-update
npm run test:resource-version
```

Il primo comando verifica il gate anche con errori JS/console e HTTP 503 reali in un browser isolato. Il secondo altera esclusivamente due file gestiti di collaudo, verifica rifiuto e ricostruzione, confronta configurazione/account/dashboard e storico Recorder, quindi controlla l'idempotenza senza riavvio. Non eseguirlo contemporaneamente alla suite isolata, che modifica legittimamente i dati personali. I risultati numerici sono in `installer-update.json`, senza contenuti o hash delle credenziali.

Il terzo controlla entrambe le istanze con profili già autenticati: URL registrata `v=37`, byte HTTP e classe eseguita devono corrispondere al sorgente senza route, cancellazione/disabilitazione della cache o reload automatici. Salva `resource-version.json`. Eseguirlo dopo la prima configurazione della suite isolata. Il numero di revisione è letto dal modulo, non duplicato nei test.

Tutti i contesti di test (matrice principale, osservatore Scheduler, account amministratore/non-admin, verifica tema nativo) applicano `browser-diagnostics.cjs`. Qualsiasi `pageerror`, `console.error`, HTTP >=400 o richiesta fallita inattesa produce un fallimento, compresi frontend HA e dipendenze esterne. Non esiste un filtro limitato al file HKI né un elenco di HTTP ignorati. Sono ammesse e registrate separatamente solo cancellazioni `ERR_ABORTED` di richieste appartenenti alla vecchia pagina durante una navigazione esplicita o alla chiusura del contesto; un abort senza quella causa resta bloccante. Query URL, bearer e JWT sono redatti prima di salvare la diagnostica. `HKI_INSTALL_RESULTS_DIR` separa le ripetizioni isolate.

Importazione riuscita del backup e guasti del disco sono verificati in memoria, per non sostituire i dati del laboratorio. L'esportazione e il rifiuto di backup invalidi sono verificati anche contro HA reale. Non vengono provati dispositivi fisici, streaming reale, PIN reali, pubblicazione HACS, Safari/Firefox o ripristino completo dell'istanza HA.

Revision 41: the isolated installation test now requires HKI's own resource to be registered automatically; it no longer repairs missing/old resources through the fixture. The backend adds resource-plan and idempotence regression cases. Run the existing isolated installation suite on a fresh instance as well as an upgrade. YAML mode must remain unmodified. HACS extensions are optional and their actual installation/loading requires a separate local test.

### Clean end-user onboarding (port 8126)

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\Start-Install-Lab.ps1 -Fresh
$env:HKI_FRESH_INSTALL='1'
npm ci
node tests/login-install.cjs owner
node tests/prepare-member.cjs
node tests/login-install.cjs member
npm run test:install
Remove-Item Env:HKI_FRESH_INSTALL
```

Manual onboarding/password entry stays in Chrome. This mode has separate browser profiles, report directory and Docker volume. It checks automatic HKI resource registration, the native Community dashboard chooser, the first-run welcome and setup, and authenticated account isolation. Existing 8124/8125 labs are unchanged. No HACS installation or Kiosk Mode behavior is implied by these tests. The YAML generated solely for simulated demo devices is not a requirement for installing HKI on a normal Home Assistant instance.

Revision 42 wizard: isolated installation test now navigates the three steps, checks that preview does not save layouts, and commits only at the final confirmation. Backend tests cover no-area Home creation, signature conflicts, idempotence and rejection of moving existing entities. Native registry edits are separate explicit actions. Browser validation pending.

Revision 43: wizard handles failed inventory requests with retry and disables editing during asynchronous operations; a separate isolated browser test exercises preview with zero selected areas, back navigation and cancellation without writes. Native registry editing is not covered by this new browser case. Run the existing full isolated suite against the deployed current package.

Revision 44: configurator browser case checks suggestion preview and draft cancellation; backend regression tests cover classes, excluded entities, one/multiple alarms, limits, saved hidden/empty preservation, stale preview and disk failure. New tests require local HA/Playwright execution.
