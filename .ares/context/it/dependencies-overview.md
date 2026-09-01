# @ares/comics — Dipendenze aReS

## Dipendenze @ares/* dichiarate

Dal `package.json`:

- `@ares/ai-3rd-party` (`workspace:^`) — **dipendenza**.
- `@ares/scd` (`workspace:^`) — **dipendenza**.
- `@ares/web-ui` (`workspace:^`) — **dipendenza** e anche **peerDependency**.

### Perché `@ares/web-ui`

È la dipendenza operativa reale per il rendering DOM. `index.js` importa da `@ares/web-ui/html5.js`:

- `setImportantStyle` — applica stili inline con priorità `!important`.
- `createAndAddElement` — crea e appende elementi DOM.
- `makeSafeDomId` — deriva identificativi DOM sicuri.

Il rendering di numeri/pagine/scene/personaggi/didascalie/dialoghi si basa interamente su queste utility.

### Perché `@ares/ai-3rd-party`

Usato dal tooling di analisi AI. In `ai/scripts/storyline-cli.js` importa da `@ares/ai-3rd-party`:

- `runCapability` — esegue capability AI (es. `analyze_project` per i buchi di trama).
- `bootstrapCliProvidersFromConfig` — bootstrap dei provider CLI.
- `listProviders`, `getProvider` — gestione provider.

### Perché `@ares/scd`

`@ares/scd` fornisce gli strumenti di analisi di progetto/contesto aReS; dichiarato come dipendenza per il supporto al contesto del tooling (e usato in fase di sviluppo).

## Chi dipende da @ares/comics

Dall'analisi delle `package.json` del workspace, **nessun altro modulo @ares/* dichiara una dipendenza da `@ares/comics`**. L'app `rufus` (applicazione utente, non package @ares) dichiara invece `@ares/comics` come dipendenza, segno che viene consumato come motore di rendering/produzione fumetti da applicazioni a valle.

## Note

- Dependency non-aReS: nessuna libreria di terze parti di rilievo a runtime per il rendering (dipende da DOM/browser); il tooling ComfyUI usa `http`/`net`/`child_process` nativi di Node.
- L'area AI (`ComfyUI`, storyline) opera su un workspace locale e non richiede configurazioni `appSetup` del runtime aReS.
