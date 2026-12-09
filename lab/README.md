# HKI compatibility lab

Independent development scaffold for testing Home Assistant 2026.12.0 with an independent custom-card prototype. The original HKI files are intentionally not loaded or modified. This is a graphical prototype, not a migrated HKI release.

## Windows / Docker Desktop

Use Docker Desktop with Linux containers and Git. From PowerShell in the repository root:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\lab\Start-Lab.ps1
```

Open http://localhost:8124, complete the local onboarding, and choose HKI Lab in the sidebar. Skip adding real devices. Toggle the three simulated lights and verify that the counter updates from 0 to 3 and back. Test the Home/Menu buttons.

The lab is only exposed on the local PC. Docker Desktop is used here for UI testing, not as a supported production Home Assistant installation. Device discovery, USB, and host networking are out of scope.

## Diagnostics

From the repository root:

```powershell
docker compose -f lab/compose.yaml ps
docker compose -f lab/compose.yaml logs --tail 150 homeassistant
docker compose -f lab/compose.yaml exec homeassistant python -m homeassistant --script check_config --config /config
```

Stop the lab without deleting its data:

```powershell
docker compose -f lab/compose.yaml down
```

The runtime directory is ignored by Git. The launcher copies the seed YAML files only when missing, so credentials and onboarding are not replaced. To update an existing lab, run `git pull` and `powershell -NoProfile -ExecutionPolicy Bypass -File .\\lab\\Update-Lab.ps1` from the repository root. This backs up and replaces the four managed lab files, validates the configuration, and restarts the container. It does not replace .storage or the database. Refresh with Ctrl+F5. The view and entity settings are in lab/seed/hki-user/views.yaml. Test toggles, counter, navigation, responsive layout and native more-info dialogs.

## Migration plan

1. Confirm native dashboard, modern templates and navigation work on the pinned version.
2. Inventory legacy template sensors, removed integrations, Lovelace Gen preprocessing and custom-card dependencies.
3. Test original HKI migration locally, retaining original entity IDs and user configuration where possible.
4. Restore header, navigation, cards and popups incrementally with regression tests.

The inherited project license is CC BY-NC-ND 4.0. Do not publish modified inherited material without permission; keep such experiments local. The lab files are independently written, and do not include copied original templates, assets or styling.

## Editable quick actions and scheduler (lab)

The Home view offers four editable action slots and five weekly schedule slots. All saved settings are stored in Home Assistant input_text helpers (255 characters each) without an initial value, so they restore after a normal restart. Empty quick slots 1 and 2 use the YAML defaults until changed or explicitly deleted. The scheduler automation evaluates each minute in Home Assistant's local time zone and executes allowed simulated input_boolean targets only. It does not depend on the browser being open. Missed times while Home Assistant is stopped are not replayed; a repeated local time at the daylight saving transition can run twice. Test with a time a few minutes ahead and close the browser. Multi-target configurations are subject to the 255-character helper limit. This is a fixed-slot prototype for demo targets, not a general production scheduling integration.

## Profile and live status

Scheduler is opened from the profile initial in either view. Its modal uses the same server-side helpers and automation; existing schedules are retained. The security indicator derives its icon and color from the alarm entity state (demo input_boolean or a configured alarm_control_panel). Opening a status badge lists only active or open associated entities, with a separate warning count for unavailable entities. The security popup keeps the alarm state separate from active sensors. The duplicated home inventory is removed. The demo security indicator indicates alarm arming, not proof that the premises are secure.

## Modular sections

The `sections` array in `lab/seed/hki-user/views.yaml` defines ordered groups. Supported types: `quick`, `info` (read-only entity or weather summary), and `entities` (configured tile IDs or explicit tile mappings). Optional keys: `icon`, `width` (full, half, third, two-thirds), `columns` for entity tiles, and `hidden: true`. The desktop grid has 12 columns and stacks on narrow screens. The redundant overview is removed. Weather uses the existing weather.forecast_home entity if available; no example forecast is fabricated. Unknown input_text states are treated as writable empty slots; missing/unavailable helpers keep default quick actions runnable but disable editing until the helper becomes available. Do not set initial values on persistent helpers. Section editing is currently YAML-based.

## Visual system

Version 11 consolidates the accumulated CSS into a single theme-driven design system, with consistent panel spacing, state-dependent accents, weather icons, localized numeric values and responsive container-based sections. Entity sections no longer reserve unused columns when fewer entities are configured. The optional tile tone is light, comfort, security or opening. The original theme remains the source of colors. All control actions retain their previous demo-only behavior.

## Visual layout editor (v12)

Open the profile menu and select Personalizza dashboard. Home and Menu have separate shared layouts. Admins can add, rename, hide, resize, reorder and remove sections and add, edit, reorder and remove cards. The catalog supports control tiles, read-only sensor/weather cards, input_number sliders, person presence and quick actions. Layouts are validated and saved by the hki_lab custom integration using Home Assistant Store and revision checks. Reload other open tabs to see changes. Existing runtime storage is not replaced. No drag-and-drop or advanced media/camera cards yet. Test save, refresh and container restart.

Version 13 shares the quick-action configuration between Home and Menu when a quick section is added to either layout. Sensor cards use the entity friendly name when no custom name is configured.

## Advanced device cards (v14)

The catalog includes climate, cover, light and camera sections. Add a section, add a card, select an entity of the matching domain and save. Existing saved layouts are not changed. The Docker lab enables the official Home Assistant demo integration (dummy entities in multiple domains). Climate controls use exposed modes, feature flags, temperature limits, fan/swing/preset attributes, and range targets. Cover controls use feature flags and HA's 0 closed / 100 open convention; light controls use supported_color_modes and exposed Kelvin bounds. Changes are sent on slider commit rather than on every drag event. Camera cards use local HA camera_proxy still images (10-second refresh while attached and visible browser tab; manual refresh), and open the native more-info dialog for live video where supported. No external camera URLs or external services are used by the card. Demo cameras may only provide still images. Test real camera streaming separately. These cards are not automatically inserted into existing layouts. The official demo integration is for the isolated lab only; do not enable it in a real installation.

## HKI Playground (v15)

Open the Demo tab or M → Esempi e test at /hki-lab/demo. This third view has its own saved layout; Home and Menu are preserved. The backend discovers entity IDs from the official demo integration's registered entities and active entity platforms. The default Demo view automatically selects up to two climate units, two covers, three lights, and two cameras, prioritizing supported features (RGB, dimming, temperature, cover position, etc.). Missing categories are explicitly reported rather than mapped to arbitrary physical devices. Read-only presence uses an available local person entity when the demo integration has none; weather and extra sensor examples use demo entities when available. Quick actions and schedules share existing lab helpers with Home/Menu and are not overwritten or auto-scheduled.

Test checklist:
- Climate: change HVAC mode, target temperature, fan/preset if supported.
- Cover: open, close, stop, and set 40% if available.
- Light: switch on/off, dim, choose RGB, Kelvin and effects where supported.
- Camera: verify still preview, manual refresh and native more-info dialog. Demo does not prove live video.
- Numeric slider: change lab temperature and verify sensor card follows.
- Security: toggle the virtual door/window/motion, inspect the active-only header popover, toggle alarm to verify lock state.
- Quick actions: create or edit an action and execute it.
- Scheduler: manually create a schedule a few minutes ahead targeting a lab boolean, close browser and check after execution; remove it afterward.
- Editor: add/reorder/hide a section, save, reload, restart. Reset via editor's Ripristina and save to return to generated examples.

The Demo page's defaults are generated when loaded; a user-saved Demo layout takes precedence. Refresh examples reloads the stored layout and discovered entities, not device states or personal data. After enabling demo, wait until Home Assistant has completed startup and reload the page if a category is absent. Never use this lab configuration on a production installation.

## UI expansion (v16)

Seven additional catalog types: media player, vacuum, alarm panel (native secure PIN/modes dialog), numerical energy history (24h REST history, no billing or cumulative inference), calendar (7d REST events), room (group members, optional /local/ photo), and generic appliance status. The Demo page adds supported official demo entities and a calculated simulated power sensor, a room group and a virtual appliance switch. Calendar examples depend on demo calendar availability. Desktop HTML drag-and-drop reorders sections and cards within their section; arrows remain available on touch devices. Editor includes a live layout schematic and searchable catalog. The profile includes browser fullscreen (not a global HA kiosk integration) and the bottom navigation links are visible. Existing saved layouts are not changed. Energy charts require recorder history, calendar requires calendar integration, and native PIN/video flows depend on HA. Native arbitrary Lovelace card embedding, custom pages, per-user preferences, onboarding wizard and HACS packaging are not implemented. Run Docker smoke tests before production use.

## UI completion pass (v17)

Profile now offers Appearance and navigation (browser-local preferences keyed by user, theme colors retained, compact/comfortable, minimal/soft, native/top/bottom navigation), page management (up to 20 custom pages, distinct server-saved layouts, accessible from HKI page links), and fullscreen. Custom pages use the Menu route with hki_page query and are not separate native HA tabs. Guided setup proposes sections from existing available HA entities and appends selected groups only to the editor draft. Native Lovelace cards use loadCardHelpers with an entity and optional name; supported built-in types and already-installed custom card types are accepted, except recursive HKI. Third-party cards requiring complex extra YAML are not guaranteed compatible. The Demo contains a native gauge example. Saved layouts remain untouched. Existing quick actions and scheduler are unchanged and demo-only. No HACS packaging or full production migration, no actual live browser test included.

## Compact card renderers (v18)

Automatico now uses HKI's semantic accessible controls for climate, covers, lights, media, vacuum, alarms, presence and sliders. Mushroom remains an explicit compatibility choice with known unnamed controls in its original 5.4.0 bundle; audits retain those violations. Native Home Assistant cards, HKI detailed controls and a native circular thermostat remain available. Energy defaults to the native HA history graph, with ApexCharts explicit and optional. Camera uses native picture-entity, with snapshots for Demo cameras. All renderers inherit the selected native HA theme. See `tests/README.md` and the root `TEST_REPORT.md` for measured results and limits.

Optional: run `powershell -NoProfile -ExecutionPolicy Bypass -File .\lab\Install-CommunityCards.ps1` from the repository root after updating. This downloads the unmodified official Mushroom v5.4.0 release asset from https://github.com/piitaya/lovelace-mushroom/releases/tag/v5.4.0 into ignored runtime storage, checking size and SHA256 when available. It does not vendor or modify upstream code. HKI checks the local resource once per page and loads it if present. If not installed or load fails, native cards are used. Existing HACS-installed Mushroom elements are reused if registered. No HACS installation required for this lab. Do not load multiple versions simultaneously. Mushroom is by piitaya and contributors, distributed under its upstream license. Additional providers (Bubble Card, ApexCharts, Advanced Camera Card) are not bundled in this pass. Browser and actual release loading still require testing.

## Community renderers and Studio (v19)

Install-CommunityCards downloads fixed official Mushroom, Bubble Card and ApexCharts releases into runtime. Use Bubble in supported section styles, ApexCharts for energy. Native fallbacks remain. Studio adds desktop/tablet/phone schematic preview, move between sections of the same type, full-width managed cards and JSON options for native/custom cards. Third-party options are administrator-authored and only trusted cards should be installed. No upstream code is bundled. Browser verification required.

## Header, rooms, popups, scheduler and backups (v20)

Admin profile: configure header badges (visibility, entity membership, main alarm), JSON backup/restore (saved layouts/pages/header/advanced schedules; imported programs disabled), and advanced Scheduler (up to 500, weekly time, sunrise/sunset, state condition, light brightness, cover position, climate target, scenes, automations respecting conditions). Existing legacy helper schedules remain separate. Scheduler uses native HA listeners, checks owner remains active admin, skips unavailable targets and has no missed-event catchup. Guided setup can filter devices by HA area (including device-inherited area). Section settings can show controls in a modal. Browser and running HA tests are still required.

## Stabilization and packaging (v21)

Sun listeners now use the documented zero-argument callback. Scheduler checks the persisted record before execution and deduplicates in process. Backup restore advances revisions even for reset views. Run `powershell -NoProfile -ExecutionPolicy Bypass -File .\\lab\\Test-Lab.ps1` after update: Node optional, HA configuration and backend validation run inside Docker. No live browser or real scheduler event test is implied by smoke tests. Build a separate preview repository tree and ZIP using `py -3 .\\lab\\Build-Marketplace.py` (or Python 3). The build copies only independent lab backend/frontend sources, with a manifest and hacs.json and setup instructions. Static frontend route is registered when packaged. Do not publish until distribution rights are confirmed and actual Marketplace installation is validated; the original repository is not changed into a public production release. The generated package requires manual YAML/resource setup.

## Bubble Card installer hotfix

Bubble v3.4.0 has no downloadable release assets. Pin v3.4.3 instead; its official JavaScript, Italian editor translation and bundled license file are verified by size and SHA256 when available. Run only the failed dependency again with `powershell -NoProfile -ExecutionPolicy Bypass -File .\lab\Install-CommunityCards.ps1 -Cards Bubble`. Existing Mushroom and ApexCharts files are untouched. No HA restart is needed for these local static files; hard-refresh the browser. Actual frontend rendering still needs a browser check.

## Alpha 0.6 functional pass (v22)

Quick action section now adds server-persisted multi-command actions (80 actions, 12 steps each), with optional confirmation, ordered execution through the current user's HA service permissions, explicit partial failure reporting, lights, switches, input booleans, cover positions, temperatures, scenes, scripts and automations. Legacy demo quick actions remain visible/editable; new definitions are included in backup/restore. Room generator (M > Gestisci pagine > Genera dalle stanze) creates a separate page per selected HA area, grouped by domain, up to 20 pages overall and 160 cards per page. Existing generated pages are not overwritten; area association survives renaming and backup. It is a snapshot, not continuous area sync. M > Card e dipendenze checks local resource presence and registered custom elements; it does not install or inspect bundle version. No actual browser/Docker test in this commit.
Version 23: header search opens native entity details; filters by domain and unavailable/unknown state. Multi-command quick actions show local result/partial failure and permit first activation of a scene whose state is unknown. Added smoke regression cases for quick actions and room generation. Tests in Docker still need to be executed.

## Alpha 0.7 Studio visual pass (v24)

Studio now has a side-by-side visual canvas and editable section list (stacked on smaller screens), desktop/tablet/phone width simulation, visual or lightweight schematic mode, and card-level edit shortcuts. Visual previews mount actual supported native or already-loaded selected managed cards in inert containers; arbitrary custom Lovelace, cameras and history charts use safe tile placeholders. Preview states are snapshots, no live control intended; preview does not load camera streams. Per-card renderer overrides inherit section style by default. Button Card v7.1.1 and Advanced Camera Card v8.2.0 are opt-in renderers with native fallback. Install only these dependencies with `powershell -NoProfile -ExecutionPolicy Bypass -File .\\lab\\Install-CommunityCards.ps1 -Cards ButtonCard,AdvancedCamera`. Camera ZIP is verified and extracted with its companion modules; no upstream code committed. Use section/card editor to select renderer. Browser and Docker tests remain necessary, including real video streams.
Version 25: Demo defaults add a four-style comparison on the same simulated light and an Advanced Camera Card example, conditional on demo entities being available. Saved Demo layouts remain unchanged; add the examples manually or reset that page if desired. Added renderer validation and preview safety regression cases. For Windows PowerShell -File, install each dependency separately (array parameters are not reliably passed by the native CLI):

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\lab\Install-CommunityCards.ps1 -Cards ButtonCard
powershell -NoProfile -ExecutionPolicy Bypass -File .\lab\Install-CommunityCards.ps1 -Cards AdvancedCamera
```

## Alpha 0.8 first appearance and health pass (v26)

Header bell opens a real-time health panel for triggered alarm entities, explicitly unavailable entities, low-battery binary sensors and numeric battery percentages (threshold 10–30%). Unknown states are not treated as offline. Counts refer to entities, not deduplicated physical devices. No push notification, background monitoring, event history or HA persistent notification synchronization. Click an alert to open native more-info. Preferences add three scoped HKI palettes (Graphite, Porcelain, Ocean) plus HA theme; stored per user in the current browser. Third-party cards may retain their own styling. Demo provides a simulated battery level and an offline toggle; these appear in the generated Demo layout if not customized. No production config changes.
Version 27: Studio adds undo/redo for up to 50 draft edits, duplicate section/card within existing server limits, section reordering and width selection in the visual canvas, and per-card width toggle for managed/native cards. Desktop HTML drag-and-drop remains within each section for card reordering. No automatic saves: explicit Save is required. Accessibility audit and browser validation remain pending.

Version 28: HKI exclusively follows the active Home Assistant theme. Removed standalone palette and card style selectors and theme overrides. Legacy palette/style preferences are ignored; density, navigation and battery alert threshold are preserved. HKI inherits HA card background, accent, text, border, radius and shadow variables; theme changes propagate through inherited CSS variables. External cards may still apply their own internal or explicitly configured styles. Browser light/dark and third-party theme tests remain necessary.

Version 29: M > Configura la casa generates missing room pages and optionally an initial Home in one validated server transaction. Existing saved Home and room pages are never replaced. Home contains at most six entities per category; camera cards open in popups. Menu displays room/page cards with current light/opening/unavailable counts based on saved visible layout entities present in the user's HA state map. Card editor has a per-device popup option for managed card categories; the card is mounted only on opening, with native fallback for detailed HKI renderer. Theme variables remain inherited from HA. Demo and existing layouts preserved. Frontend mock regression checks passed; Docker validation and browser tests still required.

## Native HKI themes

Two optional, independent native Home Assistant themes are installed by Start-Lab and Update-Lab: HKI Air (cool blue, generous card radii) and HKI Obsidian (warm bronze, compact geometric cards). Both contain light and dark modes and the modern HA primary design-token palette in addition to legacy theme variables. Select the theme and light/dark/auto mode in the **Home Assistant user profile**, not the HKI M menu. HKI inherits the selected theme; there is no forced theme on dashboard or card. Existing users retain their current theme until selecting a new one. To use these outside the lab, copy both files from lab/seed/themes to the HA config/themes folder, merge frontend: themes: !include_dir_merge_named themes into configuration.yaml if missing, then run frontend.reload_themes or restart HA. Reference: https://www.home-assistant.io/integrations/frontend/ and https://contributors.home-assistant.io/marketplace/guides/themes/. Colors were checked numerically for selected text/background and status pairs; actual HA configuration and visual verification remain pending. External cards may use internal styles.


Version 30: Air now uses 30px, Obsidian 24px, and new HKI Glass 32px corner radii. All themes are native HA themes with light/dark modes; radius is explicit at base and mode level for native and HKI cards. Glass is Apple-inspired, with translucent surfaces, soft gradient background and pill navigation; theme-defined CSS variables enable these effects only when selected in the HA profile. HKI dialogs remain near-opaque for readability. Reduced-transparency preference disables blur on the specified HKI surfaces where supported. Third-party components may retain their own styling; browser and Docker visual checks are pending. The lab scripts install all three YAML files. No forced dashboard theme or independent palette selector.


Version 31: the profile keeps direct advanced Scheduler and dashboard editing shortcuts for admins, plus a categorized Settings center. Legacy scheduler remains under Automations. Device profiles (automatic, phone, wall tablet, desktop) are stored per HA user in the current browser. Phone limits layout width; wall tablet increases key control targets and keeps HKI navigation visible. Desktop/auto retain responsive layout. Fullscreen is still browser fullscreen, not an HA kiosk/security boundary. No theme override. JavaScript mock regression checks passed; real browser testing pending.

Version 32: energy overview is available from the header lightning icon and Settings > Energy. Configure a power sensor (W/kW), separate daily/monthly period energy sensors (Wh/kWh/MWh), and an optional EUR/kWh variable tariff. Dashboard converts units correctly, shows missing data as unavailable, estimates variable costs only, and queries HA Recorder history for 24h power. It does not derive kWh from instantaneous W, use billing/tariff history, or automatically identify period meters. Settings are per user/browser. Demo uses HA Integration + Utility Meter to accumulate simulated energy; new counters begin collecting after installation, not historical synthetic numbers. Official documentation: https://www.home-assistant.io/integrations/integration/ and https://www.home-assistant.io/integrations/utility_meter/. Frontend logic tested; Docker config and chart rendering need verification.

Version 33: server-persisted per-account personal layouts and up to 40 favorites. The separate hki_lab.personal store is keyed by the authenticated connection user ID; shared backup/restore does not export or overwrite it. Settings > Personal > Layout personale edits a private copy, with reset to shared layout and revision conflict detection. Shared editing remains admin-only; non-admin private layouts cannot save arbitrary Lovelace sections. Favorites open native details and synchronize on view reload. Device preferences and energy settings remain local browser preferences. Private layouts are snapshots, not live merges of shared changes. Backend Docker tests pending.

Version 34: page settings accept an optional manually assigned floor/group name, saved in the shared store and backups. Menu groups room cards by floor with natural numeric sorting, unassigned rooms last. Added accessible dialog names, focus restoration when no other modal remains open, live editor status, larger touch controls, wrapped mobile editor controls and hidden mouse drag handles on coarse pointers (up/down buttons remain available). Native HA floor registry synchronization and full accessibility audit are still pending. Non-admin personal editor hides arbitrary Lovelace catalog entries. Frontend mock tests passed.

Version 35: integration config flow and native HA Community dashboard strategy, following https://contributors.home-assistant.io/frontend/custom-ui/strategy/. After installing the integration, restart, add HKI Lab in Devices & services, register its module as a dashboard resource and select HKI Lab under Community dashboards. No manual YAML required in storage-resource mode; YAML-mode resources still need manual configuration. The build package now contains config flow, translations and optional native themes. The existing lab YAML continues to work; its dashboard is not converted. Config entry unload not implemented: restart after removal. Frontend strategy shape verified in mock tests; no live HA UI, install or Docker test has been performed.

Version 36: guard managed camera rendering using CameraEntityFeature.STREAM (bit 2). Cameras that do not advertise streaming use a static picture-entity with no video-opening tap/hold actions even if Advanced Camera Card was selected. HKI snapshot cards and device popups suppress video/details controls for still-only cameras. Existing saved layouts are not changed. Native HA details accessed elsewhere or arbitrary custom Lovelace cards are outside this guard. Frontend regression tests passed; check fresh Docker logs after browsing Demo.

## Collaudo Alpha 0.9, revisione 36

Correttivo risorsa 37 (9 dicembre 2026): `Start-Install-Lab.ps1` ricostruisce e aggiorna i dieci file gestiti da `package-files.json`, con verifica SHA-256 contro i sorgenti, backup e conservazione dei dati HA. `-VerifyOnly` non modifica l'installazione. La risorsa è `/hki_lab/static/hki-lab-card.js?v=37` (YAML lab: `/local/hki-lab-card.js?v=37`). Per storage aggiornare la risorsa esistente; la suite isolata verifica e aggiorna quella URL tramite API HA. I test ora rifiutano tutti gli errori JS/console/HTTP/rete inattesi. Procedura e risultati effettivi nei [test](tests/README.md) e nel [report](../TEST_REPORT.md).

La suite ripetibile e le istruzioni sono in [tests/README.md](tests/README.md). Il resoconto del collaudo eseguito è in [TEST_REPORT.md](../TEST_REPORT.md). Include Playwright su desktop/tablet/smartphone, i sei temi/modalità, audit axe, misure prestazionali e test backend isolati. Gli esiti delle dipendenze esterne sono mantenuti separati da quelli del codice HKI.

Il collaudo corregge il caso delle telecamere Demo che dichiarano STREAM senza una sorgente video, il fallback delle camere statiche, i nomi accessibili dei dialoghi e dei campi, l'ereditarietà dei bordi nelle card interne alla vista panel, la selezione del renderer energetico e due casi di validazione/esecuzione dello Scheduler. Il backend deve essere aggiornato insieme alla card per fornire i metadati delle telecamere simulate. I file e gli archivi di configurazione esistenti non vengono sostituiti dai test.

Revision 38 (development after validated r37): searchable entity picker, area/domain filters, selected-only view, multi-selection and visible results, recommended header entities, batch cards with existing-card and layout limits, curated MDI picker with manual code, and advanced options collapsed in card editor. Area metadata uses existing server areas and frontend registry data when available. Single selects retained for keyboard and backward compatibility. Theme inheritance preserved. Browser regressions pending; r37 evidence applies only to original r37.

Revision 39: Settings > Appearance and device > Customize header: per-user/browser order (drag or arrows), visibility, icon changes and normal/large sizes for configurable shortcuts; profile always visible, security keeps dynamic glyph, shared hidden settings cannot be overridden. Separate Home Assistant bars panel passes documented Kiosk Mode query options to HKI navigation links, preserving custom page ID. Requires separately installed compatible Kiosk Mode resource; no DOM manipulation, automatic global cache, or security claim. Fullscreen remains available without plugin; disable_km restores bars. Browser verification pending. Revision 37 is the last full browser-tested development baseline, not r39.

Revision 40: portable dashboards receive default configurable indicators (empty entity sets, no invented sensor assignments), picker field accessibility improvements and new Playwright configurator scenarios on all three viewports. Run `npm run test:browser -- configurator` from lab after deploying the current revision. The tests do not save shared layouts or execute device services; header browser preferences are restored. Kiosk query generation is covered, actual hiding requires the optional plugin. All new browser tests and full matrix require local execution. Previous reports remain historical r37 evidence.

Revision 41 / Beta installation development: config-entry setup automatically registers or updates only the packaged HKI resource in HA storage mode, rejects aliases/duplicates, and leaves YAML untouched. Optional resource inventory uses fixed local paths and registered modules (no missing-file HTTP probes). Admins can register detected HACS modules in storage mode; actual installation/download remains in HACS. Welcome panel guides initial setup or manual layout. New integration and upgrade tests require local execution. No public release or HACS submission.

Fresh installation test (independent of ports 8124/8125): run `powershell -NoProfile -ExecutionPolicy Bypass -File .\Start-Install-Lab.ps1 -Fresh` from lab, then open http://localhost:8126. The installer uses `isolated-fresh` and a separate Compose project. It provisions default HA and simulated entities only; HKI is added from the integrations UI. No HKI YAML or resource declarations are generated. Optional theme files are packaged but not enabled on a clean HA; the default native theme works. Existing YAML configurations are not migrated. See tests/README.md for the automated flow. Tests not yet executed.

Setup wizard backend: admin-only room inventory and explicit assignment of unassigned registered entities, preview/commit using the same generation plan, stale preview detection, native floor name snapshot for new room pages and Home creation from explicit compatible entities even without any areas. Registry edits are immediate, separate from the layout transaction; existing assignments and existing HKI layouts are not overwritten. New regression tests require local HA execution.

Revision 42: first-run setup is a responsive three-step assistant. Create native floors/rooms, assign unassigned registered entities, select Home entities even without any area, and preview the exact generated layout structure. Native registry changes are explicit and immediate; dashboard generation is separate and checked against a preview signature. New pages inherit native floor names at creation. Home and existing pages are never overwritten. Preview is schematic, not live device controls. Existing resource modes are unchanged. Browser tests pending.

Header suggestions: admin-only detection of domain/device class, excludes registry hidden/disabled/config/diagnostic entities, preserves saved empty/hidden selections during first-run auto configuration, caps each indicator at 200, chooses a primary alarm only if exactly one candidate. Setup preview and commit include the same indicator plan and signature; no device commands or YAML edits. Backend regression tests added, runtime execution pending.

Revision 44: Dashboard > Indicatori superiori > Configura automaticamente gli indicatori. Preview suggestions by category; saved/edited/default selections are protected until explicitly selected for replacement. Apply changes to the draft, then save. Preserve existing visibility and primary alarm. Initial setup can configure only missing indicators atomically with the dashboard (or indicators only); no changes until final confirmation. No YAML modifications or device commands. Explicitly ambiguous opening sensors are not classified as doors/windows, only as security. Actual browser/HA validation pending.

Revision 45: per-browser/user Automatic card profile (existing HKI accessible baseline, native Home Assistant, or optional Community). Explicit per-card/section renderer settings are preserved. Community uses existing Bubble, ApexCharts and Advanced Camera integrations with native fallback and still-camera guard. Mushroom remains explicit due to known accessibility issues. Native Tile controls expanded using documented HA features. No new mandatory dependencies or third-party bundle edits. Goal: reuse upstream controls, remove duplicate HKI controls only after parity and accessibility checks. Profile selection tests added; actual browser rendering and extension compatibility still require local verification.

Revision 46: local HKI theme selector uses existing packaged YAML palettes as data via read-only websocket. No YAML configuration edits, no global theme registry changes. Per-browser/user choice and light/dark/HA-follow mode; inherit clears local overrides. Native/custom card CSS variable inheritance is intended; full visual verification pending. Native HA themes outside HKI remain managed by HA.

Revision 47: optional provider loading failures and custom card configuration failures fall back to native Lovelace cards. Studio's mounted visual previews are inert (no click or keyboard actions); edit/reorder controls remain outside the inert card. Existing per-card renderer choices, layouts and themes are preserved. Added frontend regression assertions for optional provider failure, still-camera guard and preview inertness; browser/HA validation required locally.
