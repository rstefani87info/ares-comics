# @ares/comics — Scopo, obiettivi e responsabilità

## Introduzione

`@ares/comics` è il modulo "Ares Comics engine": espone un **renderer HTML minimale** per contenuti strutturati come fumetto (numero, pagina, scena, personaggi, didascalie, dialoghi) e, nella sotto-area `ai/`, un insieme di tooling AI per generazione e analisi di progetti fumetto (workflow ComfyUI, storyline analysis, creazione progetti).

È un modulo UI/web che lavora direttamente sul DOM; **non** estende il runtime aReS via `aReS.include(...)` né registra servizi o legge `appSetup`.

## Obiettivi

- Rendere strutture editoriali a fumetti (numeri/pagine/scene) come HTML/DOM.
- Abilitare la produzione assistita di fumetti: generazione immagini via ComfyUI, schede personaggio, sceneggiature.
- Fornire un repository/storyline toolkit per gestire e verificare la coerenza di progetti `@ares/comics`.

## Responsabilità principali (area UI)

- **`ComicsHTMLRenderer`** (`index.js`): rendering di basso livello (`showNumber`, `showPage`) — cover, logo, titolo, scene, personaggi, didascalie, dialoghi, VFX.
- **`ComicsProject`** (`index.js`): factory su dominio+rendering estendibile via callback lifecycle (create/update/delete di numeri e pagine).
- **`Comics`** (`index.js`): facade statica (`renderer`, `showNumber`, `showPage`, `initComicsContainer`).

## Responsabilità principali (area AI — `ai/`)

- **ComfyUI** (`ai/comfyui/`): client (`ComfyUIClient`), health (`ComfyUIHealth`), generatori (`PanelGenerator`, `CharacterSheetGenerator`, `PanelPromptBuilder`, `ScenePromptBuilder`, `WorkflowBuilder`, `PromptSerializer`), cache/queue (`GenerationCache`, `GenerationQueue`), gestione riferimenti personaggio (`CharacterReferenceManager`), schemi (characterIdentikit, sceneSpec, panelSpec, dialogueEmotion), stili (`default`, `manga`, `noir`).
- **Generazione dialoghi** (`ai/DialogueGenerator.js`).
- **Internazionalizzazione** (`ai/internationalization/`): `TextDescriber` + locale it/en.
- **Script/CLI** (`ai/scripts/`): `comics-init`, `comics-new-number`, `comfui-generate-test`, `storyline-cli` (vedi `cli-overview.md`).

## Cosa il modulo NOTA non fa

- **Non** estende il runtime aReS (`aReS.include`), non registra servizi né legge `appSetup.config`/`appSetup.policies`.
- **Non** ha motore di rendering server-side: richiede un ambiente con DOM (browser o JSDOM).
- La documentazione `.ares/docs/it/comics.md` descrive l'area UI/rendering; l'area `ai/` (ComfyUI, storyline) è il tooling operativo più recente.

## Note

- Richiede `root` DOM reale con `ownerDocument`; degrado parziale se `pages`/`scenes` non sono array validi.
- Dipendenze operative: `@ares/web-ui` (creazione elementi DOM, stili `!important`, id sicuri).
