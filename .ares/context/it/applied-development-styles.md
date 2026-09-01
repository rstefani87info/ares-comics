# @ares/comics — Standard di sviluppo e contratto directory

## Standard di stile del codice

- **ESM puro**: `package.json` ha `"type": "module"`; tutto il codice usa `import`/`export`.
- **Modulo UI DOM**: il renderer (`ComicsHTMLRenderer`) lavora direttamente su elementi DOM usando utility di `@ares/web-ui` (`createAndAddElement`, `setImportantStyle`, `makeSafeDomId`).
- **Facade + factory + callback lifecycle**: `Comics` (facade statica), `ComicsProject.init(...)` (factory con callback create/update/delete) e `ComicsHTMLRenderer` (basso livello).
- **Area AI**: organizzata per dominio (`comfyui/`, `internationalization/`, `scripts/`), con schemi JSON in `schemas/` e stili in `styles/`.
- Gli script CLI (`ai/scripts/*`) usano parser a singolo file con flag `--` e opzioni `--json`, `--dry-run`, `--force`, ecc.

## Alberatura del modulo

```
comics/
├─ .ares/                       # contesto, docs (en/it), tasks — MANUALE
│  ├─ context/                  # README.md (+ context/it/)
│  ├─ docs/en, docs/it          # comics.md, index.md
│  └─ tasks/                    # ticket/checklist (+ attachments)
├─ .git/, .gitignore            # GENERATO (vcs) / MANUALE
├─ ai/                          # MANUALE — tooling AI
│  ├─ index.js                  # export area ai
│  ├─ DialogueGenerator.js
│  ├─ comfyui/                  # client/health/generators/schemas/styles
│  │  ├─ comfui-doctor.js       # CLI ComfyUI doctor
│  │  ├─ schemas/               # characterIdentikit, sceneSpec, panelSpec, dialogueEmotion
│  │  └─ styles/                # default.json, manga.json, noir.json
│  ├─ internationalization/     # TextDescriber + locales it/en
│  └─ scripts/                  # comics-init, comics-new-number,
│                               #   comfui-generate-test, storyline-cli
├─ node_modules/                # GENERATO (yarn install)
├─ __tests__/                   # MANUALE — smoke test (JSDOM)
├─ index.js                     # MANUALE — renderer/engine + facade
├─ package.json                 # MANUALE
└─ README.md                    # MANUALE
```

## Alberatura generata nei progetti (scaffolder `comics-init` / `comics-new-number`)

```
<progetto-comics>/
├─ numbers/                     # MANUALE — CMS dei numeri (index.json, pagine, dialogs.json, images/)
├─ characters/                  # MANUALE — schede personaggio (json + md)
├─ storyline-md/                # MANUALE — narrativa (Intro.md, numeri)
├─ tasks/                       # MANUALE (checklist) / parzialmente generato da storyline --save-tasks
├─ build/                       # GENERATO — output rendering HTML (node index.js build)
├─ dist/                        # GENERATO — artefatti distribuzione
└─ package.json, .gitignore     # MANUALE (scaffold)
```

## Distinzione GENERATO vs MANUALE

### Generato automaticamente (non va committato a mano)

- `node_modules/`, `.git/` — installazione e vcs.
- In un progetto comics generato:
  - `build/`, `dist/` — output di rendering/package (nel `.gitignore` del template: `build/`, `dist/`).
  - `numbers/**/images/generated/` e `characters/**/generated/` — immagini generate da ComfyUI (nel `.gitignore`).

### Manuale (scritto a mano, NON rigenerare/sovrascrivere)

- `src` di modulo: `index.js`, `ai/`, `__tests__/`.
- `package.json`, `README.md`, `.gitignore`, `comfui-installation.config` (se presente).
- `.ares/context/`, `.ares/docs/`, `.ares/tasks/` — documentazione e ticket.
- Nei progetti: `numbers/` (contenuti), `characters/`, `storyline-md/`, `tasks/` e le configurazioni (schemi personaggio, scene, panel, dialoghi) sono **autoriali**.

### Regola operativa

Lo scaffolder crea solo lo scheletro iniziale (stub JSON/MD) che va poi completato a mano. Non sovrascrivere i contenuti narrativi/editoriali autoriali. Le immagini e gli HTML generati (`build/`, `generated/`) sono artefatti rigenerabili e ignorati dal VCS.
