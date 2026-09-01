# @ares/comics — Panoramica CLI

## Entrypoint binari

Dal `package.json` (`bin`):

- `ares-storyline` → `./ai/scripts/storyline-cli.js`
- `ares-comics-init` / `init-comics-project` → `./ai/scripts/comics-init.js`
- `ares-comics-new-number` → `./ai/scripts/comics-new-number.js`
- `ares-comfui-doctor` / `comfui-doctor` → `./ai/comfyui/comfui-doctor.js`
- `ares-comfui-generate` / `comfui-generate-test` → `./ai/scripts/comfui-generate-test.js`

Script npm rilevanti: `test`, `storyline:status`, `storyline:plot`, `storyline:lint`, `storyline:coherence`, `storyline:all`, `image:generate`, più gli alias dei binari.

## `ares-storyline [all|status|plot|lint|coherence]`

Analisi della storyline/coerenza di un progetto comics.

- `all` (default) — esegue status + plot + lint + coherence in sequenza.
- `status` — report completamento (trama, personaggi, numeri).
- `plot` — analisi buchi di trama (euristiche + AI opzionale).
- `lint` — errori sintattici/linguistici nei file `.md`/`.txt` e JSON personaggi.
- `coherence` — coerenza `/numbers` vs `/storyline-md` (index.json, dialogs, images).

Opzioni principali: `--project-path`, `--storyline-dir`, `--numbers-dir`, `--characters-dir`, `--tasks-dir`, `--core-path`, `--save-tasks`, `--fix`, `--dry-run`, `--provider`, `--no-ai`, `--json/-j`, `--datasource[=id]`, `-h/--help`, `-v/--version`.

## `ares-comics-init [PROJECT_PATH] [opzioni]`

Scaffolder di progetti `@ares/comics` (clonato dal riferimento `rufus`). Crea l'alberatura standard, `package.json` con script e stub JSON.

Opzioni: `--name`, `--title`, `--number` (default `0001`), `--pages` (default 4), `--panels` (default 3), `--characters <a,b>`, `--yes/-y`, `--force/-f`, `--dry-run`, `--json`, `--datasource`.

## `ares-comics-new-number [PROJECT_PATH] [opzioni]`

Aggiunge un nuovo numero a un progetto esistente.

Opzioni: `--number` (default auto +1), `--pages` (default 4), `--panels` (default 3), `--force/-f`, `--dry-run`, `--json`, `--datasource`.

## `comfui-doctor [COMFYUI_PATH] [opzioni]`

Diagnostica e auto-riparazione dell'integrazione ComfyUI (installa nodi IP-Adapter/Reactor, avvia il server se spento).

Opzioni: `--dry-run`, `--no-server`, `--json`, `-h/--help`, `-v/--version`.

## `comfui-generate-test`

Genera un'immagine di test tramite ComfyUI (`image:generate`).

## Note

Il package root non è una CLI: le API principali sono la libreria `Comics`/`ComicsProject`/`ComicsHTMLRenderer` (`index.js`) e il subpath `@ares/comics/ai` (export area AI).
