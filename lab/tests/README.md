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
# Baseline frontend, configurazione HA e 17 regressioni backend isolate
powershell -NoProfile -ExecutionPolicy Bypass -File .\Test-Beta.ps1

# Tutti i test browser: desktop, tablet touch, smartphone touch
npm run test:browser

# Un singolo dispositivo o gruppo di test
npm run test:browser -- --project=phone
npm run test:browser -- quality

# Report HTML locale
npm run test:report
```

`Test-Beta.ps1 -Browser` esegue entrambe le suite. I test backend usano i moduli HA installati nel container ma archivi, utenti e servizi simulati in memoria: non modificano `.storage`.

`test-results/results.json` contiene gli esiti e le metriche; `playwright-report/index.html` contiene il report navigabile. Screenshot e allegati sono esclusi da Git. Gli audit salvano selettori e descrizioni, senza HTML delle immagini o URL con token. Le richieste HTTP sono registrate solo come percorso e stato; non vengono salvati header o frame WebSocket. Il report riassuntivo si legge con `node tests/summarize-results.cjs --details`.

`HKI_RESULTS_DIR` permette di conservare separatamente una ripetizione mirata, senza sovrascrivere il report completo. `node tests/collect-evidence.cjs` raccoglie metriche e risultati in `test-results/evidence.json`; accetta anche destinazione e percorso del JSON Playwright come primo e secondo argomento.

## Dati e ripristino

I test creano pagine con prefisso `Collaudo automatico`, azioni `Collaudo rapido` e programmi `Collaudo scheduler`; rimuovono soltanto gli ID creati durante il test. Le configurazioni dell'utente non vengono cancellate. Preferiti, preferenze locali e stati simulati modificati vengono catturati e ripristinati nei blocchi `finally`. Il Recorder conserva normalmente gli eventi generati dalle prove.

Un journal di soli ID e nomi dei dati temporanei viene conservato in `%TEMP%\hki-playwright-owned-r36.json`. Se il processo viene interrotto:

```powershell
npm run test:recover
```

Il recupero verifica sia ID sia nome prima di rimuovere un dato di collaudo; non cerca o cancella pagine per il solo prefisso. Dopo un'interruzione durante un cambio di stato/preferenza, controllare anche lo stato delle entità simulate e il tema: il journal recupera i record creati, non è un backup di HA.

## Interpretazione degli esiti

Il test `Accessibilità integrata Demo` è un controllo rigoroso anche sulle dipendenze: rimane rosso se Mushroom o altre card contengono pulsanti privi di nome accessibile. Non viene marcato come fallimento atteso né ignorato. I test dei temi controllano separatamente l'interfaccia HKI, i raggi effettivi delle card e registrano tutte le segnalazioni esterne. Bubble conserva il proprio disegno interno: non gli viene imposto il raggio delle altre card.

Lo Scheduler a browser chiuso viene eseguito una volta su desktop; le due ripetizioni su tablet e smartphone sono esplicitamente saltate. Le prove UI dello Scheduler vengono invece eseguite su tutti i viewport. Alba/tramonto, condizioni, deduplicazione e proprietario non amministratore sono coperti nei test backend isolati. Il test permessi frontend cambia soltanto la rappresentazione locale dell'utente: non equivale a una sessione reale con un secondo account.

Importazione riuscita del backup e guasti del disco sono verificati in memoria, per non sostituire i dati del laboratorio. L'esportazione e il rifiuto di backup invalidi sono verificati anche contro HA reale. Non vengono provati dispositivi fisici, streaming reale, PIN reali, pubblicazione HACS, Safari/Firefox o ripristino completo dell'istanza HA.
