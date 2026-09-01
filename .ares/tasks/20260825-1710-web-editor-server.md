# Task: Server Web aReS + Editor Visuale per Fumetti (CRUD Risorse + AI)

> Target modulo: `@ares/comics`  
> Data: 2026-08-25  
> Ticket origine: `comics/tickets/20260825-1655.md`  
> Lingua: Italiano / EN per naming tecnico

---

## 0. Obiettivo

Realizzare un **server HTTP** (basato su `@ares/web`, quindi Express) che:

1. Esponga **endpoint REST per singola risorsa** del fumetto:
   - `scene` (vignette)
   - `balloon` (balloon di dialogo, ex `dialogue`)
   - `caption` (didascalia)
   - `image` (immagine: sfondo, personaggio, foreground)
   - `visualEffect` (effetto visivo: gradienti, atmosfera, maschere)

2. Ogni endpoint **valida** il payload in ingresso, **aggiorna il file `.json`** della risorsa puntata (progetto → numero → pagina → scena → risorsa) e infine **rigenera l'HTML** del numero del fumetto editato.

3. L'HTML renderizzato deve includere, per ogni risorsa editabile:
   - Attributo `data-endpoint="/api/comics/:projectId/numbers/:n/pages/:p/scenes/:s/<tipo>/:idx"`
   - Classi CSS `"editable image"` oppure `"editable text"`

4. Uno script client-side (`comics-editor.js`) incluso in ogni pagina HTML fornisce un **menu contestuale stilizzato con icone** per modificare la risorsa tramite 8 modalità:
   1. Generatore AI testuale (prompt → 3+ varianti → radio → applica)
   2. Modifica manuale (textarea / file-upload)
   3. Modificatore posizionamento (z-index, top/left/right/bottom ±px)
   4. Modificatore trasparenza (opacity 0-1)
   5. Modificatore ingrandimento (scale, width/height, z-index invariato)
   6. Modificatore gradiente (linear/radial, direction, stops, click-through)
   7. Modificatore atmosfera (overlay colore + blueprint template)
   8. Modificatore emozione (cambia espressione personaggio via AI + immagine)

---

## 1. Architettura

```mermaid
flowchart TB
  subgraph BROWSER
    HTML[HTML numero fumetto]
    EDITOR[comics-editor.js<br/>menu contestuale]
    HTML -- class=editable + data-endpoint --> EDITOR
    EDITOR -- PATCH/POST --> API
  end

  subgraph SERVER[@ares/web Express]
    API[REST /api/comics/...]
    VALIDATOR[Validazione payload<br/>per tipo risorsa]
    REPO[ComicsRepository<br/>JSON read/write]
    RENDER[HTML Regenerator<br/>Comics.renderer.showNumber]
    AI[DialogueGenerator +<br/>CharacterEmotionService]

    API --> VALIDATOR --> REPO --> RENDER
    API --> AI
  end

  subgraph DISK[File System Progetto]
    DIRPROJ[progetto/<id>/]
    DIRPROJ --> NUM[numbers/<n>.json]
    DIRPROJ --> CHAR[characters/*.json]
    DIRPROJ --> ASSETS[assets/scene_<s>_image_<i>.png]
    DIRPROJ --> DISTHTML[dist/number_<n>.html]
  end

  REPO -- JSON read/write --> NUM
  REPO -- save upload --> ASSETS
  RENDER -- write --> DISTHTML
```

### 1.1 Convenzione path JSON progetto (shape obbligatoria)

```
<projectRoot>/
├── project.json                 { id, name, description, contextualInfo }
├── characters/                  { id, name, physical, voice, personality, references }
│   └── <characterId>.json
├── numbers/
│   ├── 1.json                   ← numero del fumetto (shape sotto)
│   └── 2.json
├── scenes/
│   └── <sceneId>.json           (opzionale: split risorse pesanti)
├── assets/
│   ├── images/
│   └── uploads/
└── dist/
    ├── number_1.html            ← generato dal server
    └── editor.css               (stile menu contestuale + modali)
```

### 1.2 Shape `numbers/<n>.json` (contratto di lettura/scrittura)

TUTTI gli endpoint scrivono su questo file; il campo `version` gestisce lock ottimistico.

```json
{
  "number": 1,
  "version": 17,
  "logo":    { "src": "assets/logo.png", "text": "Logo", "style": {} },
  "title":   { "src": "assets/title.png", "text": "Titolo", "style": {} },
  "cover":   { "src": "assets/cover.jpg", "style": {} },
  "style":   { "background": "#000" },
  "description": "numero 1",
  "contextualInfo": "anno 1947, autunno, New York",
  "characters": ["rufus", "elena"],
  "history": "puntata precedente...",
  "pages": [
    {
      "layout": { "style": {} },
      "scenes": [
        {
          "id": "scene_0",
          "image": { "src": "...", "style": { "position":"absolute", "top":"0", ... }, "alt": "" },
          "style": { "position":"relative", "width":"50%", ... },
          "camera": { "shot":"medium", "angle":"eye-level", "composition":"" },
          "characters": [
            {
              "id": "character_0_rufus",
              "characterId": "rufus",
              "name": "Rufus",
              "src": "assets/chars/rufus_01.png",
              "emotion": "serious",
              "style": { "position":"absolute", "left":"20%", "bottom":"0", "zIndex":"100", "width":"30%" }
            }
          ],
          "captions": [
            {
              "id": "caption_0_0",
              "text": "Quella notte il vento portava odore di pioggia.",
              "style": { "position":"absolute", "top":"10px", "zIndex":"200", ... }
            }
          ],
          "dialogues": [
            {
              "id": "dialogue_0_0",
              "characterId": "rufus",
              "text": "Sembra che qualcuno ci abbia preceduti.",
              "mode": "thought",
              "emotions": [["serious", 70], ["suspicious", 30]],
              "style": { "position":"absolute", "top":"20%", "left":"10%", "zIndex":"300", ... }
            }
          ],
          "visualEffects": [
            {
              "id": "vfx_0_0",
              "type": "gradient",
              "config": { "direction":"to bottom", "stops":[["rgba(0,0,0,0)",0],["rgba(0,0,0,0.7)",1]] },
              "style": { "position":"absolute", "inset":"0", "zIndex":"150", "pointer-events":"none" }
            },
            {
              "id": "vfx_0_1",
              "type": "atmosphere",
              "blueprint": "flashback-sepia",
              "intensity": 0.4,
              "style": { "position":"absolute", "inset":"0", "zIndex":"500", "pointer-events":"none" }
            }
          ]
        }
      ]
    }
  ]
}
```

---

## 2. Fase 1 — Backend: Server aReS Web + REST Endpoints

### 2.1 File da creare

| File (abs path) | Ruolo |
|---|---|
| `c:/Users/rstef/workspace/rs/aReS/comics/server/index.js` | Entrypoint: `aReSInitialize(aReS)` → registra route, repo, render service |
| `c:/Users/rstef/workspace/rs/aReS/comics/server/ComicsRepository.js` | CRUD su JSON, lock ottimistico `version`, upload immagini |
| `c:/Users/rstef/workspace/rs/aReS/comics/server/ResourceSchemas.js` | Validazione payload con Joi/custom-validator (minimo roll-your-own) |
| `c:/Users/rstef/workspace/rs/aReS/comics/server/HtmlRegenerator.js` | Carica numbers/N.json → `Comics.renderer.showNumber()` → salva `.html` |
| `c:/Users/rstef/workspace/rs/aReS/comics/server/CharacterEmotionService.js` | Wrapper AI per generare immagine personaggio con nuova emozione |
| `c:/Users/rstef/workspace/rs/aReS/comics/server/routes/scenes.js` | PATCH `/scenes/:sceneId` |
| `c:/Users/rstef/workspace/rs/aReS/comics/server/routes/dialogues.js` | CRUD `/dialogues/:id` (balloon) |
| `c:/Users/rstef/workspace/rs/aReS/comics/server/routes/captions.js` | CRUD `/captions/:id` |
| `c:/Users/rstef/workspace/rs/aReS/comics/server/routes/images.js` | CRUD `/images/:id` (image scene o character) |
| `c:/Users/rstef/workspace/rs/aReS/comics/server/routes/visualEffects.js` | CRUD `/visualEffects/:id` |
| `c:/Users/rstef/workspace/rs/aReS/comics/server/routes/ai.js` | POST `/ai/generate-dialogue`, `/ai/generate-caption`, `/ai/generate-emotion-image` |

### 2.2 Endpoint contract (registrati in `server/index.js` come router mount su `/api/comics/:projectId/numbers/:numberId`)

Base route: `/api/comics/:projectId/numbers/:n`

```
PATCH  /pages/:p/scenes/:s                            → modifica meta scena (style, camera, image)
GET    /pages/:p/scenes/:s                            → GET scena completa
PATCH  /pages/:p/scenes/:s/dialogues/:idx             → balloon: patch { text, style, emotions, mode }
POST   /pages/:p/scenes/:s/dialogues                  → balloon: create
DELETE /pages/:p/scenes/:s/dialogues/:idx             → balloon: delete
PATCH  /pages/:p/scenes/:s/captions/:idx              → caption: patch { text, style }
POST   /pages/:p/scenes/:s/captions                   → caption: create
DELETE /pages/:p/scenes/:s/captions/:idx              → caption: delete
PATCH  /pages/:p/scenes/:s/images/:idx                → image: patch { src, style, alt }; multipart se upload
POST   /pages/:p/scenes/:s/images                     → image: create (multipart upload)
DELETE /pages/:p/scenes/:s/images/:idx                → image: delete
PATCH  /pages/:p/scenes/:s/visualEffects/:idx         → vfx: patch { type, config, blueprint, intensity, style }
POST   /pages/:p/scenes/:s/visualEffects              → vfx: create
DELETE /pages/:p/scenes/:s/visualEffects/:idx         → vfx: delete
POST   /ai/generate-dialogue                          → { character, scene, context, emotions?, instruction?, variants? } → variants[]
POST   /ai/generate-caption                           → { scene, context, instruction?, variants? } → variants[]
POST   /ai/generate-emotion-image                     → { characterId, currentImageSrc, oldEmotion, newEmotion, sceneContext } → { newSrc, prompt, seed }
POST   /regenerate                                    → forza rigenerazione HTML del numero
GET    /html                                          → restituisce HTML renderizzato (statico o generato on-the-fly)
```

### 2.3 Flow PATCH tipico (pseudocodice in server/index.js)

Ogni route CRUD deve:

```
1. Validare :projectId, :n (numero), :p (pagina), :s (scena), :idx via ResourceSchemas
2. ComicsRepository.lockRead(projectId, n) → carica numbers/N.json + controlla header If-Match === version
3. Trovare la risorsa target tramite path:
   dialogues[idx] → pages[p].scenes[s].dialogues[idx]
4. Applicare patch (unire shallow + sostituire campi style, text, ecc.)
5. ResourceSchemas.validate(resource)
6. ComicsRepository.write(projectId, n, data, version+1)
7. HtmlRegenerator.regenerate(projectId, n)  → scrive dist/number_N.html
8. Restituisce 200 { ok:true, version, path, resource, regeneratedAt } + header ETag
9. Se qualunque step fallisce: rollback della write (scrittura transazionale: write to .tmp + rename atomico)
```

### 2.4 ComicsRepository.js — API minime

```js
class ComicsRepository {
  constructor({ projectRootResolver }) {}
  resolvePaths(projectId, number)                // → { jsonPath, distDir, assetsDir }
  async readNumber(projectId, number)            // → { data, version }
  async writeNumber(projectId, number, data, expectedPrevVersion)  // lock ottimistico + write atomico
  async findResourceByPointer(projectId, number, pointer)
    // pointer = { page, scene, collection: 'dialogues'|'captions'|'images'|'visualEffects'|'characters', index }
  async saveImageUpload(projectId, number, sceneId, multerFile) // → src relativo "assets/..."
  async bumpVersion(projectId, number, newData)  // version++ + write atomico
}
```

### 2.5 ResourceSchemas.js — Validazione

Nessuna dipendenza esterna. Validatori manuali che restituiscono `{ valid, errors: [...] }`.

**Regole minime:**
- `text` (dialoghi/caption): stringa non vuota, ≤ 500 char
- `style`: oggetto con chiavi CSS valide (allown list: position, top, left, right, bottom, zIndex, width, height, opacity, transform, background, filter, pointer-events, inset)
- `emotions`: `[[name, pct], ...]` con pct numero o stringa '%'
- `visualEffects.type` ∈ `['gradient', 'atmosphere', 'vignette', 'blur']`
- `image.src`: stringa non vuota oppure multipart `file` field
- `version`: numero intero positivo, If-Match header === current.version

### 2.6 HtmlRegenerator.js

```js
class HtmlRegenerator {
  constructor({ renderer = new ComicsHTMLRenderer() }) {}
  async regenerate(projectId, number, repo)
    // 1. repo.readNumber() → data
    // 2. costruire root DOM: usa jsdom se backend Node, oppure string template
    //    Alternativa più semplice: generare HTML statico via stringa (vedi §3.2)
    // 3. Comics.renderer.showNumber(data.number, data.logo, data.title, data.cover, data.style, root, data.pages)
    // 4. Iniettare <script src="/public/comics-editor.js"> + <link rel="stylesheet" href="/public/editor.css">
    // 5. Scrivere: <project>/dist/number_<N>.html
    // 6. Restituire { htmlPath, size, generatedAt }
}
```

> Strategia rendering: se il renderer è DOM-based, usare `jsdom` (dipendenza opzionale, peer). Se non disponibile, fallback a string template minimale. Per MvP usare string template (più veloce e senza peerDep).

---

## 3. Fase 2 — Renderer HTML: `data-endpoint` + classi `editable`

### 3.1 Modifiche a `ComicsHTMLRenderer.showPage/scene/...` in `comics/index.js`

Per OGNI risorsa creata, applicare:

| Tipo risorsa | Elemento creato | classi | `data-endpoint` |
|---|---|---|---|
| scene.image (immagine sfondo) | `<img>` | `editable image` | `/api/comics/:pId/numbers/:n/pages/:p/scenes/:s/images/0` |
| scene.characters[i] (personaggio) | `<img>` (o `<div>` se src) | `editable image editable-character` | `/api/comics/:pId/numbers/:n/pages/:p/scenes/:s/images/character_${i}` |
| scene.dialogues[i] (balloon) | `<div>` | `editable text editable-balloon` | `/api/comics/:pId/numbers/:n/pages/:p/scenes/:s/dialogues/${i}` |
| scene.captions[i] (didascalia) | `<div>` | `editable text editable-caption` | `/api/comics/:pId/numbers/:n/pages/:p/scenes/:s/captions/${i}` |
| scene.visualEffects[i].type=gradient | `<div>` | `editable image editable-vfx editable-gradient` | `/api/comics/:pId/numbers/:n/pages/:p/scenes/:s/visualEffects/${i}` |
| scene.visualEffects[i].type=atmosphere | `<div>` | `editable image editable-vfx editable-atmosphere` | `/api/comics/:pId/numbers/:n/pages/:p/scenes/:s/visualEffects/${i}` |

Ogni elemento DEVE avere anche:
- `data-resource-type` = `image` | `dialogue` | `caption` | `visualEffect`
- `data-project-id`, `data-number`, `data-page`, `data-scene`, `data-index` (campi piatti per comodità JS client)
- `data-version` (ETag attuale) — usato per `If-Match` header in PATCH

**Implementazione in `index.js`:** aggiungere metodi helper `_tagEditable(element, { projectId, number, page, scene, type, index, endpoint, version })` che imposti classi + data-* attribute.

---

## 4. Fase 3 — Frontend: `comics-editor.js` + `editor.css`

### 4.1 File da creare

| Path | Ruolo |
|---|---|
| `c:/Users/rstef/workspace/rs/aReS/comics/public/comics-editor.js` | Entrypoint: `window.ComicsEditor.init({ baseUrl })` → mount menu contestuale + modali |
| `c:/Users/rstef/workspace/rs/aReS/comics/public/editor.css` | Stile menu contestuale (icone), modali, overlay, slider |
| `c:/Users/rstef/workspace/rs/aReS/comics/public/editor-assets/*.svg` | Icone: ✏️ manual, 🤖 AI-generate, 📐 position, 🔍 scale, 💧 opacity, 🌈 gradient, ☁️ atmosphere, 😀 emotion, ✅ apply, ❌ cancel |

### 4.2 Entrypoint HTML injection (in HtmlRegenerator + in ComicsHTMLRenderer se usato in frontend)

```html
<link rel="stylesheet" href="/@ares/comics/editor.css">
<script type="module" src="/@ares/comics/comics-editor.js" data-base-url="/api/comics" data-project-id="..." data-number="1"></script>
```

Il server `comics/server/index.js` monta `express.static` per servire `comics/public/*` sotto `/@ares/comics/`.

### 4.3 Architettura `comics-editor.js` (struttura classi interne)

```
ComicsEditor (singleton)
├── init({ baseUrl, projectId, number })
├── ContextMenu (mountato su body, position absolute)
│   └── items: [ Manual, AI, Position, Scale, Opacity, Gradient, Atmosphere, Emotion ]
├── ModaleManager
│   ├── openAiPromptModal → textarea + submit
│   ├── openAiChoiceModal → 3+ <div> con <input type=radio> + apply
│   ├── openManualTextModal → <textarea> value = innerText corrente
│   ├── openManualImageModal → <input type=file accept="image/*"> + preview
│   ├── openPositionModal → 5 input: zIndex, topDelta, leftDelta, rightDelta, bottomDelta (±px)
│   ├── openScaleModal → slider width/height (0.1x - 5x), lock aspect checkbox
│   ├── openOpacityModal → slider 0-1 step 0.01
│   ├── openGradientModal → direction select, 2-4 color stops, preview
│   ├── openAtmosphereModal → blueprint select + intensity slider + custom color picker
│   └── openEmotionModal → elenco emozioni (joy, sad, anger, fear, surprise, disgust, neutral, ...) + preview 3 varianti
├── ApiClient (fetch wrapper)
│   ├── async patch(endpoint, body, ifMatchVersion)
│   ├── async post(endpoint, bodyOrForm)
│   ├── async ai(endpoint, payload)  → varianti
│   └── async regenerate()
└── OptimisticUpdater
    └── optimisticApplyLocal(element, patch) → rollback se fetch fallisce
```

### 4.4 Flow tipico: AI Dialogue Generator (modalità 1)

```
1. Right-click (o long-press) su elemento .editable-text
2. ContextMenu.show(x, y, element)
3. Click "AI Genera varianti" → openAiPromptModal()
   - textarea: placeholder = "Riscrivi la battuta con tono ironico ma teso..."
   - value pre-popolato: testo originale dell'elemento
4. Submit → POST `${baseUrl}/ai/generate-dialogue`
   body: { characterId, sceneContext, emotions, instruction: promptTextarea.value, variants: 3 }
5. Risposta: [{ text }, { text }, { text }]
6. openAiChoiceModal(variants)
   - 3 card con <input type=radio name=variant value=0/1/2>
   - card mostra testo integrale, con evidenziazione differenze (opzionale)
7. Click "Applica" → PATCH `${element.dataset.endpoint}`
   body: { text: variants[chosenIndex].text, style: {...currentStyle} }
   headers: If-Match = dataset.version
8. Successo:
   - optimistic update innerHTML
   - dataset.version = response.version
   - POST `${baseUrl}/regenerate` (opzionale, se server-rendered è canonico)
   - toast "Salvato e numero rigenerato"
9. Fallimento: mostra errore e annulla optimistic
```

### 4.5 Flow tipico: Modificatore Emozione (modalità 8)

Solo per elementi con classe `editable-character`.

```
1. Click Emotion dal menu → openEmotionModal()
2. Lista emozioni standard + personalizzata:
   - neutral, happy, sad, angry, fearful, surprised, disgusted, cunning, tender, shouting, whispering, crying, laughing
3. Scelta emozione → POST `${baseUrl}/ai/generate-emotion-image`:
   { characterId, oldEmotion: <current>, newEmotion, currentImageSrc, sceneContext }
4. Risposta: { newSrc, seed, prompt } + 2 alternative
5. Radio-choice + Applica
   → PATCH `${character data-endpoint}` { src: newSrc, emotion: newEmotion, style }
6. Rigenera HTML → refresh img.src + toast
```

### 4.6 Flow: Gradient + Atmosphere con `pointer-events:none`

Tutti i modifier VFX DEVONO impostare `style.pointer-events = "none"` se z-index > elementi editabili sottostanti, **a meno che non si stia modificando quello stesso layer**.  
Nel ContextMenu step:
```
Quando ContextMenu è aperto su un VFX layer, il client temporaneamente imposta
style.pointer-events = "auto" per catturare il click, e lo ripristina a "none"
non appena la modale viene chiusa.
```

### 4.7 editor.css — stili minimi obbligatori

Classi da produrre:
- `.editable:hover { outline: 2px dashed #2979ff; outline-offset: 2px; cursor: context-menu; }`
- `.editable.editing { outline: 2px solid #2979ff; }`
- `.comics-context-menu { position:fixed; z-index:99999; background:#1e1e1e; color:#fff; border-radius:6px; padding:4px 0; box-shadow:0 4px 12px rgba(0,0,0,.4); }`
- `.comics-context-menu .item { display:flex; align-items:center; gap:8px; padding:6px 14px; cursor:pointer; } .item:hover { background:#2979ff; }`
- `.comics-modal-backdrop { position:fixed; inset:0; background:rgba(0,0,0,.6); z-index:100000; display:flex; align-items:center; justify-content:center; }`
- `.comics-modal { background:#fff; color:#111; max-width:600px; width:92%; border-radius:8px; padding:20px; }`
- `.comics-slider-row { display:flex; align-items:center; gap:12px; margin:8px 0; }`
- `.comics-toast { position:fixed; bottom:20px; right:20px; padding:10px 16px; border-radius:6px; background:#111; color:#fff; z-index:100001; }`

---

## 5. Fase 4 — Integrazione Backend AI per Emozioni

File: `comics/server/CharacterEmotionService.js`

Dipende da:
- `@ares/ai-3rd-party` (per prompt emozione + coordinate)
- `ComfyUIClient` oppure `MockImageProvider` come definito in `comics/tickets/attachments/comfyui_comic_generator_integration.md` (§12, §32, §33)

```js
class CharacterEmotionService {
  constructor({ provider = new MockImageProvider(), dialogueGenerator, characterRepo }) {}
  async generateVariants({ characterId, oldImageSrc, oldEmotion, newEmotion, sceneContext, variants = 3 })
    // 1. characterRepo.read(characterId) → physical, clothing, reference images
    // 2. promptBuilder: costruisce prompt ComfyUI (stile fumetto, posa, costume, emozione, scena)
    // 3. se provider è ComfyUIClient: genera 3 PNG diversi (seed differenti)
    // 4. altrimenti Mock: restituisce percorsi placeholder
    // 5. salva assets in <project>/assets/characters/<id>/emotion_<newEmotion>_<seed>.png
    // 6. return [{ newSrc, seed, prompt, bbox? }, ...]
}
```

---

## 6. Fase 5 — Smoke Test + Verifiche

### 6.1 Test minimi da aggiungere in `comics/__tests__/server.test.js`

```
- GET  / → 404 o welcome
- PATCH /api/comics/test-proj/numbers/1/pages/0/scenes/0/dialogues/0
  body: { text: "Ciao", style: { top: "10%" } }
  → 200, response.version incrementato
- PATCH con If-Match sbagliato → 409 Conflict
- POST  /api/comics/test-proj/numbers/1/ai/generate-dialogue → 3 varianti minimo
- POST  /api/comics/test-proj/numbers/1/regenerate → crea dist/number_1.html
- Upload immagine multipart /images → 200 + src saved
```

### 6.2 Checklist di chiusura del task (criteri di accettazione)

- [ ] 1. Server startabile con `node comics/server/index.js` usando `aReS.include(comicsServerModule)`
- [ ] 2. Tutti gli endpoint rispondono con status coerenti (200/201/400/404/409/500)
- [ ] 3. Validazione payload: payload sbagliato → 400 con `{ errors: [...] }`
- [ ] 4. Lock ottimistico: 2 patch concorrenti con stessa version → 1 vince 1 fallisce 409
- [ ] 5. HTML generato ha `data-endpoint` e classi corrette per TUTTE le risorse di 1 pagina di test
- [ ] 6. Menu contestuale appare su right-click di almeno 3 tipologie (balloon, caption, character image)
- [ ] 7. AI modale → 3 varianti → scelta → patch → optimistic + refresh funziona end-to-end
- [ ] 8. Modificatore posizione: cambia z-index e top/left e salva correttamente in JSON
- [ ] 9. Modificatore gradiente: produce `visualEffects[].config.stops` validi e HTML con `pointer-events:none`
- [ ] 10. Modificatore atmosfera: blueprint preset salvato correttamente + intensità
- [ ] 11. Modificatore emozione: ritorno 3 varianti (mock va bene) e PATCH successo
- [ ] 12. `yarn workspace @ares/comics test` verde

---

## 7. Riferimenti file esistenti (toccare SOLO dove strettamente necessario)

- [comics/index.js](file:///c:/Users/rstef/workspace/rs/aReS/comics/index.js) → aggiungere `data-endpoint` + classi `editable` in `showNumber/showPage`
- [comics/package.json](file:///c:/Users/rstef/workspace/rs/aReS/comics/package.json) → aggiungere `@ares/web` tra peerDeps, `exports: { "./server": "./server/index.js", "./public/*": "./public/*" }`, script `test:server`
- [comics/ai/DialogueGenerator.js](file:///c:/Users/rstef/workspace/rs/aReS/comics/ai/DialogueGenerator.js) → già creato nel task precedente; usarlo da `routes/ai.js`

---

## 8. Ordine di implementazione consigliato (13 step incrementali)

```
Step  1. Scaffold: creare cartelle comics/server, comics/server/routes, comics/public
         + package.json exports aggiornato + peerDep @ares/web
Step  2. ResourceSchemas.js: validatori base + test
Step  3. ComicsRepository.js: read/write + lock ottimistico + test atomicità rename(tmp)
Step  4. HtmlRegenerator.js: generazione HTML statico via template string (senza jsdom per MvP)
Step  5. server/index.js: bootstrap aReS include + mount router base + 404
Step  6. Implementare 1 route PATCH: dialogues (MVP), poi PATCH scene/captions/images/vfx
Step  7. routes/ai.js → POST generate-dialogue / generate-caption → usa DialogueGenerator
Step  8. Modificare ComicsHTMLRenderer (index.js) → _tagEditable() + data-endpoint/classi
Step  9. comics-editor.js v1: ContextMenu + 1 sola modalità (Manual Text)
Step 10. editor.css con hover outline + context menu stile
Step 11. Aggiungere 7 modalità restanti (AI, Position, Scale, Opacity, Gradient, Atmosphere, Emotion) — una per uno, con smoke test manuale
Step 12. CharacterEmotionService.js (mock) + integrazione route POST /ai/generate-emotion-image
Step 13. smoke.test.js esteso + test server → yarn workspace @ares/comics test verde
```

> Non saltare step, non ottimizzare prematuramente. MvP = 1 endpoint funzionante + 1 modalità editor funzionante. Solo dopo estendere.
