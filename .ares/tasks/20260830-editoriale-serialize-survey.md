# Checklist Migliorie aReS Comics — Editoriale + `storyline serialize` + Survey Integration

> Data: 2026-08-30
> Ambito: `@ares/comics` + dipendenze (`@ares/survey`, `@ares/ai-3rd-party`, `@ares/story-character-2d`)
> Progetto di riferimento (template/override): `c:\Users\rstef\workspace\rs\aReS\rufus`
>
> **Scope dei 3 blocchi:**
> **A)** Sistema gestione risorse editoriali (logo editore, stili disegno, layout impaginazione, stili balloon/didascalie)
> **B)** Implementazione `ares-storyline serialize [NUMERO...]` (MD→JSON + prompt immagini EN categorizzati su filesystem)
> **C)** Integrazione `@ares/survey` (survey defaults caricati da comics + override per progetto; domande generate analizzando tutti i campi salvabili di scene/dialoghi JSON)

---

## Alta Priorità

- [ ] **A1 — Schema `EditorialStyleConfig` (contratto risorse editoriali)**

  > Nota: creare il file `c:\Users\rstef\workspace\rs\aReS\comics\src\editorial\schemas\editorialStyleConfigSchema.js` (o cartella `ai/comfyui/schemas/editorialStyleConfigSchema.js` per mantenere coerenza con `sceneSpecSchema` e `panelSpecSchema`).
  >
  > **Cosa deve esportare il contratto (seguire pattern factory + validate di `sceneSpecSchema.js`):**
  > 1. `createEditorialStyleConfig(partial?)` → factory che popola default sensati.
  > 2. `validateEditorialStyleConfig(cfg)` → ritorna `{ valid, errors }`.
  > 3. TypeDoc JSDocklet per ogni campo (contratto pubblico).
  >
  > **Struttura minima obbligatoria da implementare:**
  > ```
  > publisher: {
  >   logo: {
  >     src: string (path assoluto/relativo a root progetto o URL),
  >     text: string (testo fallback del logo),
  >     style: { top, left, width, height, objectFit, position? }  // pattern già usato in rufus/numbers/0001/index.json logo
  >   },
  >   name: string,                                    // nome editore
  >   imprint: string | null                           // imprint/collezione
  > },
  > drawing: {
  >   generalStyle: string,                            // es. "chiaroscuro realistico, line art inked, manga B&W"
  >   photographMode: boolean,                         // true se si usa foto invece di disegno
  >   textureHint: string | null,                      // es. "carta kraft 300gsm texture"
  >   palettePreset: "sepia" | "noir_bw" | "flat_color" | "painterly" | "custom" | string,
  >   techniques: {
  >     flashback: string,                             // prompt snippet EN: "muted sepia tones, faded film grain, vignette border"
  >     dream_sequence: string,                        // "soft focus, iridescent edges, watercolor wash"
  >     slow_motion: string,                           // "motion blur trailing edges, frozen expression detail"
  >     memory_fragment: string,                       // "torn paper edge fragments, overlapping semi-transparent"
  >     present: string | null                         // default per scene normali, null = generalStyle
  >   }
  > },
  > layoutGrid: {
  >   columns: number (default 3),                     // numero MAX di vignette per riga (cell span min 1 fino a columns)
  >   rows: number (default 4),                        // numero MAX di righe per pagina
  >   cellSpan: {
  >     gapX: string (default "8px"),                  // distanza HORIZONTALE tra rettangoli vignette (CSS gap grid)
  >     gapY: string (default "8px"),                  // distanza VERTICALE tra rettangoli vignette
  >     pagePadding: string (default "16px 24px")      // padding esterno della griglia
  >   },
  >   pageSize: { width: string (default "800px"), height: string (default "1200px") }  // formato pagina
  > },
  > styleSystem: {
  >   fonts: {
  >     body: string (default "'Comic Neue', 'Comic Sans MS', cursive"),       // font dialoghi
  >     captions: string (default "Georgia, 'Times New Roman', serif"),        // font didascalie
  >     display: string (default "'Bangers', Impact, sans-serif")              // font titoli/onomatopee
  >   },
  >   strokes: {
  >     panelBorder: string (default "2px solid #1a1a1a"),
  >     balloonOutline: string (default "1.5px solid #111"),
  >     captionOutline: string | null (default "none")
  >   },
  >   colors: {
  >     background: string (default "#ffffff"),
  >     panelBg: string | null (default null = trasparente),
  >     balloon: {
  >       bg: string (default "#ffffff"),
  >       text: string (default "#111111"),
  >       tailColor: string (default same as bg)
  >     },
  >     caption: {
  >       bg: string (default "#111111"),
  >       text: string (default "#f5f5f0"),
  >       borderColor: string (default "#2d2d2d")
  >     }
  >   },
  >   textLimits: {
  >     maxBalloonRows: number (default 6),          // MAX numero righe testo in un balloon
  >     maxCaptionRows: number (default 8),          // MAX numero righe in una didascalia
  >     maxCharsPerBalloon: number (default 320),    // safety length
  >     lineHeight: number (default 1.35)            // moltiplicatore interlinea
  >   }
  > }
  > ```

- [ ] **A2 — Loader/saver `EditorialStyleManager` + integrazione in `ComicsProject` / `loadCmsProject`**

  > Nota: creare `c:\Users\rstef\workspace\rs\aReS\comics\src\editorial\EditorialStyleManager.js` (o percorso alternativo coerente).
  >
  > Responsabilità:
  > - `load(projectRoot)` → cerca `[root]/editorial-style.json`, se non esiste ritorna il default di `createEditorialStyleConfig()`. Backup automatico con timestamp se esistente prima della scrittura.
  > - `save(projectRoot, cfg)` → valida prima di scrivere (uso `validateEditorialStyleConfig` + throw con errori).
  > - `applyOverride(baseCfg, overridePartial)` → merge (shallow merge per 1° livello, deep per colors/fonts/strokes/textLimits).
  > - Metodi helper statici: `defaultConfig()`, `serializeForPrompt(cfg)` → produce stringa compatta INGLESE pronta da iniettare nel prompt AI per `serialize`.
  >
  > Integrazione nel template:
  > - Estendere `c:\Users\rstef\workspace\rs\aReS\rufus\index.js` `loadCmsProject` per caricare l'editorial style in `project.editorialStyle` e propagarlo a `validateCms()` e `serializeCms()`.
  > - Scaffoldare un `editorial-style.json` stub dentro `rufus/` (esempio con preset noir B&W per rufus), righe ~20.

- [ ] **A3 — Propagazione stili in `ComicsHTMLRenderer`**

  > Nota: leggere i campi `styleSystem` + `layoutGrid` da `project.editorialStyle` quando `showNumber/showPage` renderizza:
  > - `<style>` iniettato inline con variabili CSS (`--balloon-bg`, `--font-body`, `--grid-gap-x`, `--max-rows {textLimits.maxBalloonRows} → line clamp`)
  > - La grid CSS del pannello deve usare `layoutGrid.columns / rows / cellSpan.gapX/gapY/pagePadding/pageSize.width+height`.
  > - `<img>` del logo in copertina: prende `editorialStyle.publisher.logo.*` (se nel numero non esiste un logo locale, fallback a quello editoriale).
  > - Verifica: `textLimits.maxBalloonRows` deve attivare `display:-webkit-box; -webkit-line-clamp:N`. Se superato, aggiungere warning di lint nel JSON.

---

- [ ] **B1 — Registrare capability `decompose_storyline` in `@ares/ai-3rd-party`**

  > Nota: nel file [Orchestrator.js](file:///c:/Users/rstef/workspace/rs/aReS/ai-3rd-party/src/orchestrator/Orchestrator.js#L31-L60) aggiungere tra i CAPABILITY_PRESETS una entry `decompose_storyline` e registrarla con `.forEach`:
  > ```js
  > ["decompose_storyline", {
  >   name:"Decomponi storyline MD in scene JSON",
  >   description:"Trasforma file .md di numeri fumetto in array di scene/pannelli + prompt immagini EN secondo SceneSpecSchema",
  >   preferredProviders:["cli-opencode","cli-aider","cli-goose","api-openai","sample"],
  >   tokenBudget: 24000,
  >   timeoutMs: 120000
  > }]
  > ```
  > Aggiornare anche `defaultScoreFor` in [Orchestrator.js](file:///c:/Users/rstef/workspace/rs/aReS/ai-3rd-party/src/orchestrator/Orchestrator.js#L125-L142) aggiungendo mapping tag `capabilityToTag["decompose_storyline"] = ["generalReasoning","planBuild","docPass"]`.

- [ ] **B2 — Implementare subcommand `serialize` in `ares-storyline`**

  > Nota: modificare `c:\Users\rstef\workspace\rs\aReS\comics\ai\scripts\storyline-cli.js`.
  >
  > **Interfaccia CLI (contratto pubblico):**
  > ```
  > ares-storyline serialize [numero1 numero2 ...]
  >   --project-path PATH       (default: cwd)
  >   --storyline-dir PATH      (default: [root]/storyline-md)
  >   --numbers-dir PATH        (default: [root]/numbers)
  >   --characters-dir PATH     (default: [root]/characters)
  >   --provider ID             (default: resolveBestProvider('decompose_storyline'))
  >   --no-ai                   (solo euristiche deterministic, senza AI)
  >   --dry-run                 (non scrive file su disco)
  >   --json / -j               (output JSON report)
  >   --datasource[=id]         (registrazione datasource, pattern altri comandi)
  >   --force / -f              (sovrascrive JSON/prompt esistenti)
  > ```
  >
  > **Sintassi parametro numeri:**
  > - `ares-storyline serialize` → tutti i file `#???? *.md` in storyline-dir (regex pattern `^#(\d{4})`)
  > - `ares-storyline serialize 0001` → solo numero 0001
  > - `ares-storyline serialize 0001 0003 0007` → elenco numeri
  > - Ignorare silenziosamente numeri il cui MD non esiste (ma report in `warnings[]`)
  >
  > **Dove inserire il codice:**
  > - In [storyline-cli.js riga 840](file:///c:/Users/rstef/workspace/rs/aReS/comics/ai/scripts/storyline-cli.js#L840-L846) → `seq` se `opts.command === "serialize"` allora esegui `await serializeStoryline(paths, ctx)`.
  > - Funzione `async serializeStoryline(paths, ctx)` (creare nuova sezione file prima di `main()`).
  > - Aggiungere il case nel parser CLI `parseCli` per accettare positional args dopo `serialize`.

- [ ] **B3 — Modulo `MarkdownSceneDecomposer` + `PromptForImagesGenerator`**

  > Nota: creare due file nuovi:
  > - `c:\Users\rstef\workspace\rs\aReS\comics\ai\serializers\MarkdownSceneDecomposer.js`
  > - `c:\Users\rstef\workspace\rs\aReS\comics\ai\serializers\PromptForImagesGenerator.js`
  >
  > **Flow B (core serialize) — 9 step obbligatori:**
  >
  > **Step B3.1 — Scopri file MD numero**
  > Pattern: per `numero=0001` cerca in `storylineDir` file il cui nome inizi con `#0001` oppure `0001-`. Prendi la prima occorrenza valida (estensione `.md`).
  >
  > **Step B3.2 — Preprocessa MD**
  > Classe `MarkdownSceneDecomposer`:
  > - `preprocess(rawMd)` → rimuovi "[Cap successivo → ...]" finale; estrai titolo da prima riga `# titolo`; splitta in paragrafi narrativi separati da blank line.
  > - `findCharacterReferences(md, loadedCharacters)` → regex nomi personaggi da `display_name` e `aliases` (se esistono in scheda); restituisce array match per paragrafo.
  >
  > **Step B3.3 — Costruisci contesto prompt per AI**
  > Usare `PromptAssembler` (da `@ares/ai-3rd-party`) e concatenare:
  > - **CONTRATTO JSON**: allega come stringa il risultato di `SceneSpecSchema → factory e campi`, `PanelSpecSchema`, `EditorialStyleConfig.serializeForPrompt()`.
  > - **PERSONAGGI**: per ogni personaggio caricato da `characters/`, includi `{system_name, display_name, physical.description, personality.traits, identikit.costumes[].name}` (solo summary, non l'intero JSON).
  > - **CONTESTO PAGINA/LAYOUT**: `editorialStyle.layoutGrid (columns/rows/cellSpan)` → AI deve rispettare max panels per pagina = columns*rows.
  > - **RICHIESTA PRINCIPALE (INGLESE, hardcoded)**:
  >   ```
  >   You are a comic book storyboard editor. Decompose the narrative markdown below
  >   into an array of PAGES containing PANELS (max panels per page = {grid}).
  >   For EACH PANEL produce:
  >   (A) structured JSON scene[] matching SceneSpecSchema;
  >   (B) distinct image prompts IN ENGLISH, each categorized and assigned a stable
  >       identifier as specified below:
  >       CATEGORIES (file name pattern: "{category}-{id}.prompt"):
  >         - background: "{bg_name_or_snake_case}"
  >         - character-{system_name}: full reference for the character in this pose/emotion
  >         - context_image-{snake_case_description}: singular noun phrase, e.g. marching_soldiers, crowd, wooden_wall, ancient_village
  >         - balloon: "balloon-{panelIndex}-{speechIndex}" (for speech tail positioning)
  >       LANGUAGE FOR PROMPTS: ENGLISH ONLY. DO NOT write prompts in Italian.
  >       For reference photography/illustration style use editorialStyle.techniques fields
  >       (flashback → muted sepia tones, faded grain; dream → soft focus; slow motion → blur; memory → torn paper fragments; present → generalStyle).
  >       Respect max characters per balloon = {max} and max rows = {rows}.
  >   ```
  >
  > **Step B3.4 — Esegui LLM**
  > - `Orchestrator.resolveBestProvider('decompose_storyline', {provider: opts.provider})`
  > - `provider.runCapability('decompose_storyline', {prompt, mdText, context})`
  > - Se `--no-ai`: fallback a split deterministico (1 panel per paragrafo; prompt generati con template string senza AI).
  >
  > **Step B3.5 — Parsing + validazione risposta AI**
  > - La risposta LLM DEVE contenere un blocco ````json ... ````. Usare regex per estrarre.
  > - Validazione sequenziale OBBLIGATORIA per ogni scena:
  >   `SceneSpecSchema.validateScene(s)` + `PanelSpecSchema.validatePanel(p)`.
  > - Scartare e loggare in `ctx.warnings` i pannelli non validi. Limite massimo pannelli per pagina = `layoutGrid.columns * layoutGrid.rows`.
  >
  > **Step B3.6 — Genera prompt file su filesystem (PUNTO CRITICO UTENTE)**
  >
  > Usare `PromptForImagesGenerator.writeAll(projectRoot, numero, panels, opts)`:
  >
  > **Path OBBLIGATORIO (nessuna variante):**
  > `[projectRoot]/numbers/[numero_uscita_4digit]/images/prompt/`
  > - Esempio: `rufus/numbers/0001/images/prompt/`
  >
  > **Nome file OBBLIGATORIO:**
  > `{categoria}-{identificativo}.prompt` (estensione `.prompt` — NON `.json` o `.txt`)
  >
  > **Categorie e identificativi:**
  >
  > | Categoria | Pattern nome file | Esempio | Quando generare |
  > |---|---|---|---|
  > | `background` | `background-{snake_case_place_or_set}.prompt` | `background-dacia_roman_road.prompt` | 1 per scena (o condiviso se stesso set). AI sceglie nome descrittivo snake_case EN |
  > | `character-{sysname}` | `character-{sysname}-{pose_or_emotion}.prompt` | `character-rufus-marching_angry.prompt`, `character-metelico-stregone_menace.prompt` | Uno per personaggio *per pannello* se cambia posa/espressione/costume. `sysname` = `character.system_name` (stesso scheda personaggio, case-sensitive). |
  > | `context_image-{desc}` | `context_image-{snake_case_concetto}.prompt` | `context_image-marching_soldiers.prompt`, `context_image-wooden_wall.prompt`, `context_image-ancient_village_square.prompt` | Ogni volta che serve un elemento di sfondo ripetibile o prop che non è un personaggio. AI genera la descrizione snake_case EN (max 6 parole). |
  > | `balloon` | `balloon-{panelIndex_4digit}-{speechIndex_2digit}.prompt` | `balloon-0001-01.prompt` | Per ogni battuta/didascalia con balloon (prompt per posizione coda + calligrafia, se si usa generazione). |
  >
  > **Contenuto file `.prompt` (testo libero, UNA SOLA riga principale, opzionali righe key:value in testa):**
  > ```
  > # style: noir B&W inked chiaroscuro
  > # character: rufus
  > # technique: present
  > # seed: 78234
  > Roman legionary Rufus Vitruvius in marching pose, front view, angry gaze, detailed plate armor with eagle emblem, worn leather straps, cinematic key light from upper right, high contrast black and white manga ink style, sharp linework, 8k
  > ```
  > La prima riga è la keyword `# chiave: valore`. L'ULTIMA riga (o righe consecutive senza #) è il PROMPT VERO E PROPRIO per ComfyUI/SD. TUTTO IN INGLESE.
  >
  > **Regola deduplicazione:**
  > - Due prompt identici a parità di categoria + id (normalizzati) → scrittura solo una volta. Opzione `--force` sovrascrive.
  > - Il generatore scrive un file manifest `images/prompt/_manifest.json` con mappa `{panelId → {bg:..., chars:[...], contextImages:[...], balloons:[...]}}` per tracciare quale prompt serve a quale pannello.

  > **Step B3.7 — Arricchimento dialoghi con `DialogueGenerator`**
  > - Passare ogni elemento `dialogs[]` a `DialogueGenerator.enrich({character, scene, existingText, variants:2})` (già importabile da [DialogueGenerator.js](file:///c:/Users/rstef/workspace/rs/aReS/comics/ai/DialogueGenerator.js))
  > - Salvare separato: `numbers/[numero]/[pagina]/dialogs.json` pattern già in rufus 0001/00001/dialogs.json
  > - Eseguire `mergeDialogsIntoScenes()` già presente in [rufus/index.js](file:///c:/Users/rstef/workspace/rs/aReS/rufus/index.js#L69-L99) → portare la funzione dentro `comics` utils così non è in template project.
  >
  > **Step B3.8 — Scrittura pagine e numero index**
  > - `numbers/[numero]/index.json` → estendere struttura già presente in [rufus/numbers/0001/index.json](file:///c:/Users/rstef/workspace/rs/aReS/rufus/numbers/0001/index.json) aggiungendo campo `editorial: {...}` e `pages: ["00001","00002",...]`
  > - `numbers/[numero]/[pageid]/index.json` → `{ panels: [ {layout, scenes, captions} ] }` pattern già esistente in rufus
  >
  > **Step B3.9 — Report CLI**
  > - Report human: statistiche (numero pagine generate, pannelli tot, prompt tot per categoria, warning per superamento `maxBalloonRows` / `maxCharsPerBalloon`)
  > - Report `--json`: `{ ok:bool, numbers:[{number, pages, panels, promptCount:{bg,character,context,balloon}}], errors, warnings}`

- [ ] **B4 — Aggiornare `comics-new-number.js` per scaffolding `images/prompt/`**

  > Nota: nel comando `ares-comics-new-number` ([comics-new-number.js](file:///c:/Users/rstef/workspace/rs/aReS/comics/ai/scripts/comics-new-number.js)) creare anche la sottocartella `images/prompt` vuota + `_manifest.json` stub `{}` per ogni pagina, in modo che il filesystem sia già corretto prima di `serialize`.

---

- [ ] **C1 — Analisi tutti i campi JSON salvataggi → mapping domande survey**

  > Nota: lavorare su documento di riferimento (qui stesso ticket) e produrre mapping esaustivo.
  >
  > **Fonti di tutti i campi da analizzare (OGNI campo salvabile deve avere una domanda survey se influisce sulla qualità AI):**
  > - **Scene (sceneSpecSchema.js)**: `id, camera.{framing,angle,distance,description}, background.{location,time,lighting,environment,weather,timeOfDay,architecturalStyle,atmosphere,vfx}, foreground.props[], characters[].{reference,position,action,expression,gaze,costume,bodyLanguage,cameraFraming}, captions[].{text,position,style,placement}`
  > - **Dialoghi (dialogs.json)**: `panelId, speaker, text, variants[].{text, emotions, framing, poseHints}`, numero righe, chars, balloon placement
  > - **Personaggio (character.json + identikit)**: `system_name, display_name, aliases, physical.*, personality.*, voice.*, identikit.body, costumes, expressions, poses`
  > - **Prompt (files .prompt)**: `category, style, technique, seed, testo prompt vero`
  > - **Editoriale (A1)**: `publisher.*, drawing.*, layoutGrid, styleSystem (tutti i sottocampi colors fonts strokes textLimits)`
  >
  > **Output di questo step:** tabella dentro un docklet JSDocklet del modulo `SurveyIntegration.js` (file in C2) che mappa `percorso.campo` → `id_domanda_survey + tipo di risposta (single|multiple|open|scale|boolean) + options suggerite`.

- [ ] **C2 — Aggiungere `@ares/survey` tra dipendenze di `@ares/comics` + file survey defaults**

  > Nota:
  > 1. In [comics/package.json](file:///c:/Users/rstef/workspace/rs/aReS/comics/package.json) → `"dependencies": { "@ares/survey": "workspace:^" }`.
  > 2. Creare cartella `c:\Users\rstef\workspace\rs\aReS\comics\surveys\` e file **`default-editorial-storyline.json`** (registrato come schema `SurveyConfig` versione `1.0`, pattern già esistente in [ares-init.json](file:///c:/Users/rstef/workspace/rs/aReS/survey/surveys/ares-init.json)).
  >
  > **Struttura survey DEFAULT (categorie e domande minime — minimo 25 domande, ID numerici progressivi per override)**
  >
  > | ID | Categoria | Tipo | Domanda IT | Opzioni |
  > |---|---|---|---|---|
  > | 1 | `publisher` | open | Nome dell'editore/imprint | (free text) |
  > | 2 | `publisher` | boolean | Hai un logo file da usare in copertina? | yes/no |
  > | 3 | `drawing_style` | single | Stile generale di disegno | (chiaroscuro realistico / manga B&W inked / flat color americano / acquerello / fotografico / altro) |
  > | 4 | `drawing_style` | boolean | Utilizzare la modalità fotografia (invece di disegno)? | yes/no |
  > | 5 | `drawing_style` | scale | Intensità del contrasto (1=basso…5=altissimo) | scale 1-5 |
  > | 6 | `techniques` | multiple | Quali tecniche narrative/visive servono nel fumetto? | flashback seppia / dream sequence soft-focus / slow-motion blur / memory frammenti cartacei / onomatopee esplosive |
  > | 7 | `layout` | scale | Numero massimo di colonne per pagina (1…6) | scale 1-6 (default 3) |
  > | 8 | `layout` | scale | Numero massimo di righe per pagina (1…8) | scale 1-8 (default 4) |
  > | 9 | `layout` | single | Distanza (cell span gap) tra vignette | compatta 4px / standard 8px / larga 16px / molto larga 24px |
  > | 10 | `layout` | open | Dimensione pagina (width × height) in pixel | default: 800×1200 |
  > | 11 | `fonts` | single | Font per balloon dialoghi | Comic Neue / Comic Sans / Action Man / Another Typewriter / OpenDyslexic / altro |
  > | 12 | `fonts` | single | Font per didascalie (caption boxes) | Georgia / Times / Courier / Special Elite / altro |
  > | 13 | `fonts` | single | Font per titoli e onomatopee | Bangers / Impact / Anton / altro |
  > | 14 | `colors` | single | Paletta generale dei colori | Bianco e nero / Seppia / Tinte calde / Tinte fredde / Flat color brillante / Custom |
  > | 15 | `colors` | open | Colore sfondo pagina (es #fff, #171412) | (esadecimale CSS) |
  > | 16 | `colors` | open | Colore sfondo balloon + colore testo | 2 valori esadecimali |
  > | 17 | `colors` | open | Colori didascalia (bg + testo + bordo) | 3 valori |
  > | 18 | `strokes` | single | Spessore contorno pannelli | nessuno / sottile 1px / medio 2px / spesso 4px |
  > | 19 | `strokes` | single | Stile contorno balloon | nessuno / standard / doppio / tratteggiato |
  > | 20 | `text_limits` | scale | Massimo righe di testo consentite in un balloon (1…12) | scale 1-12 (default 6) |
  > | 21 | `text_limits` | scale | Massimo righe in didascalia (1…16) | scale 1-16 (default 8) |
  > | 22 | `characters` | open | Elenco personaggi principali (uno per riga, formato `sysname: Nome Visuale`) | testo libero parsabile |
  > | 23 | `characters` | multiple | Che tipo di caratterizzazione è più importante? | aspetto fisico / tratti personalità / tono di voce / costumi / pose / background |
  > | 24 | `scenes` | single | Lunghezza media desiderata di una scena | 1 pannello / 2-3 pannelli / 4-6 pannelli / un'intera pagina |
  > | 25 | `scenes` | multiple | Quali metadati devono sempre essere presenti in ogni scena? | location / time / lighting / weather / props / emozioni personaggio |
  > | 26 | `prompt_language` | boolean | Forza la generazione dei prompt SEMPRE in inglese (consigliato)? | Sì (raccomandato) / No |
  > | 27 | `ai_provider` | single | Provider AI preferito per decompose_storyline | opencode CLI / aider CLI / goose CLI / OpenAI API / Anthropic API / stub sample |
  >
  > **Le domande devono essere BILINGUE (IT/EN) come le I18nString di `@ares/survey/contract` (esempio in [ares-init.json](file:///c:/Users/rstef/workspace/rs/aReS/survey/surveys/ares-init.json) — ogni `question`/`options.text`/`help` è `{ it:"...", en:"..." }`)**

- [ ] **C3 — Classe `SurveyStack` (base comics + override progetto) + integrazione nel Prompt Builder**

  > Nota: creare `c:\Users\rstef\workspace\rs\aReS\comics\src\survey\SurveyStack.js`.
  >
  > Responsabilità:
  > - `static resolve(projectRoot)` → ritorna `{ defaultLoaded: Survey, projectLoaded: Survey|null, merged: Survey }`
  >   1. Carica survey di default da percorso package `@ares/comics/surveys/default-editorial-storyline.json` → metodo `Survey.fromFile()` già presente in [Survey.js riga 271](file:///c:/Users/rstef/workspace/rs/aReS/survey/src/Survey.js#L271-L277)
  >   2. Cerca nel progetto in `[root]/surveys/editorial-override.json` e `[root]/surveys/*.json` con `metadata.tags.includes("comics-editorial")`
  >   3. Esegue merge tramite `Survey.merge()` (usa internamente `mergeSurveyConfigs` per ID domanda, esistente in [contract.js](file:///c:/Users/rstef/workspace/rs/aReS/survey/src/contract.js#L128-L165))
  > - `toPromptContext(survey)` → produce un blocco stringa inglese pronto da concatenare al prompt LLM in B3.3, es. `"Publisher name: Editrice X; Drawing style: chiaroscuro realistico B&W inked; Layout max cols: 3; Max rows balloon: 6..."`. Solo domande con risposta compilata (default value da survey o answer fornita).
  > - `fillDefaultsAndSave(projectRoot, answers)` → salva un file di risposte `surveys/answers-editorial.json` non distruttivo.

- [ ] **C4 — Survey di override di esempio per progetto rufus**

  > Nota: creare `c:\Users\rstef\workspace\rs\aReS\rufus\surveys\editorial-override.json` con override per ID domanda:
  > Esempi di override da includere:
  > - ID 3 (stile disegno) → value="noir_bw_inked" (diverso dal default)
  > - ID 7 (colonne) → 3
  > - ID 8 (righe) → 4
  > - ID 14 (paletta) → "Bianco e nero"
  > - ID 15 (bg pagina) → "#171412"
  > - ID 22 (personaggi) → "rufus: Rufus Vitruvius, livio: Livio, metelico: Metelico, giulia: Giulia la Gallica"
  >
  > Inoltre creare `c:\Users\rstef\workspace\rs\aReS\rufus\editorial-style.json` corrispondente (stesso contenuto del survey risposto serializzato in `EditorialStyleConfig`).

- [ ] **C5 — Iniezione survey nel comando `serialize` (storyline-cli)**

  > Nota: nella pipeline `serializeStoryline(paths, ctx)` del punto B, aggiungere come step 0 (PRIMA di `PromptAssembler`):
  > ```
  > const surveyStack = SurveyStack.resolve(paths.root);
  > ctx.surveyContext = surveyStack.toPromptContext(surveyStack.merged);
  > ```
  > Poi nel prompt di B3.3 concatenare `\n[SURVEY PREFERENCES]\n${ctx.surveyContext}`.
  >
  > Aggiungere anche un subcommand secondario: `ares-storyline survey show [--json]` → stampa merged survey e le preferenze serializzate per prompt.

- [ ] **C6 — `ares-storyline survey init` scaffolding override vuoto in progetto**

  > Nota: comando utile per utenti: copia template vuoto `editorial-override.json` dal modulo comics nella cartella `[root]/surveys/` del progetto, popolando solo le domande a cui l'utente vuole rispondere (ID + valore). Idempotente: se esiste già non sovrascrive senza `--force`.

---

## Contratto Modulo (API Pubbliche)

- [ ] Esportare via `package.json → exports`:
  > - `@ares/comics/editorial` → `./src/editorial/index.js` (re-export `createEditorialStyleConfig`, `validateEditorialStyleConfig`, `EditorialStyleManager`)
  > - `@ares/comics/survey` → `./src/survey/index.js` (re-export `SurveyStack`, costanti domanda ID)
  > - `@ares/comics/serializers` → `./ai/serializers/index.js` (re-export `MarkdownSceneDecomposer`, `PromptForImagesGenerator`)
  > - `@ares/comics/ai/schemas/editorialStyleConfigSchema` → path schema (stesso pattern di sceneSpecSchema in exports)

- [ ] Backward compatibility con progetti esistenti senza editorial-style.json:
  > - `EditorialStyleManager.load()` non deve mai throware se file mancante → sempre default + warning soft in report.

- [ ] Contratto file `.prompt` (estensione, header # key: value, ultima riga prompt vero):
  > - Documentato in JSDocklet di `PromptForImagesGenerator.writeAll()`.

## Packaging

- [ ] Aggiornare [comics/package.json](file:///c:/Users/rstef/workspace/rs/aReS/comics/package.json) dependencies: aggiungere `"@ares/survey": "workspace:^"`.
- [ ] Aggiungere script npm in comics/package.json:
  > ```
  > "storyline:serialize": "ares-storyline serialize",
  > "storyline:survey:show": "ares-storyline survey show",
  > "storyline:survey:init": "ares-storyline survey init"
  > ```
- [ ] Aggiungere i 3 nuovi bin in sezione `bin` (opzionale, già `ares-storyline` c'è — sono subcommand):
  > (nessun nuovo bin richiesto; subcommand dentro `ares-storyline`)
- [ ] In [rufus/package.json](file:///c:/Users/rstef/workspace/rs/aReS/rufus/package.json) aggiungere script `storyline:serialize`, `storyline:survey:show` come alias (per user convenience).

## Dipendenze e Peer Dependencies

- [ ] Verificare `@ares/survey` risolve `@ares/core` già presente nel workspace.
- [ ] `MarkdownSceneDecomposer` e `PromptForImagesGenerator` dipendono SOLO da: `node:fs/promises`, `node:path`, `@ares/files` (se disponibile, altrimenti `node:fs` diretto), `@ares/ai-3rd-party`, `@ares/comics → schemas`. NO nuove dipendenze esterne.
- [ ] `EditorialStyleManager` → zero dipendenze esterne (solo node:fs + schema).

## Robustezza Runtime

- [ ] **Validazione LLM output safety**: nel parsing JSON da risposta LLM usare try/catch + massimo 2 retry con prompt di errore "Your JSON failed validation against SceneSpecSchema. Error: … Fix and return ONLY JSON block" (se `--no-ai` viene skippato).
- [ ] **Backup automatico**: prima di sovrascrivere `numbers/XXXX/*.json`, `editorial-style.json`, `images/prompt/*.prompt` fare una copia con suffisso `.bak-[YYYYMMDD-HHmmss]`.
- [ ] **Safe filename sanitizer**: la funzione di generazione nome file `{category}-{id}.prompt` DEVE usare regex `/[^a-z0-9_\-]/gi → ""` per evitare path traversal o nomi non validi su Windows.
- [ ] **Massimo prompt safety**: troncare prompt > 3000 caratteri a word boundary + warning (i modelli image hanno limitazioni context).
- [ ] **Atomic write**: tutti i file JSON e .prompt scritti tramite `fs.writeFile(path + ".tmp", data)` poi `fs.rename()` → evita file corrotti se crash a metà scrittura.
- [ ] **Coerenza path**: TUTTI i path prodotti devono essere normalizzati con `path.resolve` e confrontati con project root per evitare scritture fuori cartella.

## Qualità (Test e Lint)

- [ ] **Smoke test `__tests__/editorial-smoke.test.js`**:
  > - `createEditorialStyleConfig()` produce campi minimi e `validateEditorialStyleConfig` ritorna valid=true.
  > - `EditorialStyleManager.save/load` roundtrip su temp dir.
- [ ] **Smoke test `__tests__/serialize-smoke.test.js`**:
  > - Usando `--no-ai` + file MD minimale, si produce 1 pagina con 2 pannelli e vengono creati N file `.prompt` (es. 2 bg, 1 character, 1 context_image, 2 balloon) in percorso corretto.
  > - Verificare estensione `.prompt` e presenza header `# style:` e `# technique:`.
  > - Verificare `_manifest.json` correlazione pannello → prompt.
- [ ] **Smoke test `__tests__/survey-smoke.test.js`**:
  > - `SurveyStack.resolve()` caricando path di test con defaults + override → merge corretto (ID domanda 3 value sostituito).
  > - `toPromptContext()` produce stringa inglese non vuota.
- [ ] **Lint e type**: eseguire `yarn workspace @ares/comics test` e `GetDiagnostics` prima di chiudere il ticket.

## Documentazione e Adozione

- [ ] Aggiornare [docs/it/comics.md](file:///c:/Users/rstef/workspace/rs/aReS/comics/.ares/docs/it/comics.md) e [docs/en/comics.md](file:///c:/Users/rstef/workspace/rs/aReS/comics/.ares/docs/en/comics.md) sezione nuova:
  > - **Sistema Editoriale (stili/layout/colori)** — file path, schema, esempi
  > - **`ares-storyline serialize`** — contratto CLI, esempi di uso, spiegazione categoria prompt
  > - **Survey integration** — defaults, come sovrascrivere nel proprio progetto, ID domande
- [ ] Aggiungere esempio concreto: `rufus/` → output atteso di `ares-storyline serialize 0001 --no-ai --dry-run` nella cartella `rufus/numbers/0001/images/prompt/` (allegare 1-2 esempi di `.prompt` generati nella documentazione).
- [ ] Ticket di follow-up (scrivere in chiusura questo file):
  > - **Task successivo 1**: Collegare `PanelGenerator / ComfyUIClient` al manifest `_manifest.json` → prende direttamente i prompt pre-generati in `.prompt` anziché ricostruirli in runtime.
  > - **Task successivo 2**: Comando `ares-storyline serialize --roundtrip` che converte indietro JSON → MD per editor round-trip.
  > - **Task successivo 3**: Esportare stili come CSS variabili file `editorial.css` generato automaticamente.

---

## Note finali / Stato iniziale checklist

- File **creati in questo ticket (0 oggi, da implementare)**:
  - `comics/src/editorial/schemas/editorialStyleConfigSchema.js`
  - `comics/src/editorial/EditorialStyleManager.js`
  - `comics/src/editorial/index.js`
  - `comics/ai/serializers/MarkdownSceneDecomposer.js`
  - `comics/ai/serializers/PromptForImagesGenerator.js`
  - `comics/ai/serializers/index.js`
  - `comics/src/survey/SurveyStack.js`
  - `comics/src/survey/index.js`
  - `comics/surveys/default-editorial-storyline.json`
  - `rufus/editorial-style.json`
  - `rufus/surveys/editorial-override.json`

- File **modificati in questo ticket**:
  - `comics/package.json` (exports, dependencies, scripts)
  - `comics/ai/scripts/storyline-cli.js` (subcommand serialize + survey show/init)
  - `comics/ai/scripts/comics-new-number.js` (scaffold images/prompt/)
  - `ai-3rd-party/src/orchestrator/Orchestrator.js` (capability decompose_storyline)
  - `rufus/index.js` (integrazione loadCmsProject editorialStyle + mergeDialogsIntoScenes importata da comics utils)
  - `rufus/package.json` (scripts alias serialize/survey)
