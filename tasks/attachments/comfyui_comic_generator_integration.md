# Integrazione ComfyUI + IP-Adapter/FaceID nel Comic Generator Node.js

## Obiettivo

Integrare ComfyUI come motore grafico del software esistente di generazione fumetti.

Il software esistente deve rimanere il **motore narrativo e di composizione**:

- legge trama in Markdown/JSON;
- legge schede personaggi;
- legge scene/vignette;
- gestisce dialoghi e didascalie;
- compone il fumetto tramite template HTML;
- deve continuare a funzionare anche senza AI grafica.

ComfyUI deve diventare un **servizio di rendering opzionale delle immagini delle vignette**.

Il sistema deve essere progettato in modo che Node.js possa:

1. verificare/configurare l'installazione di ComfyUI;
2. verificare modelli e custom nodes necessari;
3. gestire le reference visuali dei personaggi;
4. costruire o modificare workflow ComfyUI;
5. inviare una vignetta a ComfyUI;
6. attendere il completamento;
7. recuperare l'immagine generata;
8. salvarla nella struttura del progetto;
9. collegarla automaticamente alla vignetta già gestita dal renderer HTML;
10. mantenere la possibilità di sostituire manualmente l'immagine generata.

---

# 1. Architettura desiderata

```text
PROJECT
│
├── trama/
├── characters/
├── scenes/
├── panels/
├── generated/
│
└── ai/
    └── comfyui/
        ├── ComfyUIClient.js
        ├── ComfyUIInstaller.js
        ├── ComfyUIHealth.js
        ├── WorkflowLoader.js
        ├── WorkflowBuilder.js
        ├── CharacterReferenceManager.js
        ├── PanelPromptBuilder.js
        ├── PanelGenerator.js
        ├── GenerationQueue.js
        ├── GenerationCache.js
        └── workflows/
            ├── character-reference.json
            ├── panel-faceid.json
            ├── panel-ipadapter.json
            └── panel-multi-character.json
```

Separare rigorosamente:

```text
Narrative layer
      ↓
Panel specification
      ↓
AI generation layer
      ↓
Generated image
      ↓
HTML comic renderer
```

Non inserire dipendenze ComfyUI nel parser della trama o nel renderer HTML.

---

# 2. Principio fondamentale

NON generare il fumetto completo tramite ComfyUI.

ComfyUI deve generare esclusivamente:

```text
panel image
```

Il software esistente continuerà a generare:

```text
HTML
CSS
balloon
dialogues
captions
page layout
```

Questo evita che il modello AI generi testo nei balloon e permette di mantenere il controllo tipografico.

---

# 3. Interfaccia software desiderata

Creare un servizio:

```js
const image = await comicAI.generatePanel(panel);
```

Esempio:

```js
const panel = {
    id: "page-01-panel-03",

    scene: {
        description: "Rufus enters the abandoned office",
        location: "abandoned office",
        time: "night",
        lighting: "dramatic"
    },

    camera: {
        shot: "medium",
        angle: "slightly low",
        composition: "Rufus entering from the left"
    },

    characters: [
        {
            id: "rufus",
            pose: "walking",
            expression: "serious",
            action: "opening the door"
        }
    ],

    style: "comic-default"
};

const result = await comicAI.generatePanel(panel);
```

Risultato:

```js
{
    success: true,
    imagePath: ".../generated/page-01/panel-03.png",
    prompt: "...",
    seed: 123456,
    workflow: "panel-faceid",
    metadata: {}
}
```

---

# 4. Configurazione

Creare:

```text
config/comfyui.json
```

Esempio:

```json
{
    "enabled": true,
    "host": "127.0.0.1",
    "port": 8188,
    "baseUrl": "http://127.0.0.1:8188",
    "clientId": "comic-generator",
    "timeout": 600000,

    "workflow": {
        "default": "panel-faceid"
    },

    "generation": {
        "width": 1024,
        "height": 1024,
        "steps": 25,
        "cfg": 6.5,
        "sampler": "euler",
        "scheduler": "normal"
    },

    "characterConsistency": {
        "enabled": true,
        "faceId": true,
        "ipAdapter": true,
        "faceIdWeight": 0.85,
        "ipAdapterWeight": 0.75
    }
}
```

Non hardcodare questi valori nei servizi.

---

# 5. ComfyUIClient

Implementare un client HTTP puro Node.js.

Metodi minimi:

```js
class ComfyUIClient {

    async healthCheck()

    async uploadImage(filePath)

    async queuePrompt(prompt)

    async getHistory(promptId)

    async getImage(filename, subfolder, type)

    async waitForCompletion(promptId)

    async interrupt()

}
```

Non dipendere da una libreria Node non necessaria se fetch nativo è sufficiente.

Il client deve gestire:

- timeout;
- retry limitati;
- errori HTTP;
- ComfyUI non disponibile;
- prompt rifiutato;
- workflow non valido;
- generazione interrotta.

---

# 6. API ComfyUI

Utilizzare l'API HTTP di ComfyUI.

Concettualmente:

```text
POST /prompt
```

per accodare il workflow.

Il risultato contiene un:

```text
prompt_id
```

Poi utilizzare:

```text
GET /history/{prompt_id}
```

per recuperare lo stato/risultato.

Per il monitoraggio realtime utilizzare WebSocket:

```text
/ws
```

Il sistema deve supportare inizialmente il polling perché è più semplice da rendere robusto.

Successivamente aggiungere WebSocket.

---

# 7. Workflow

NON costruire il grafo ComfyUI completamente a runtime nella prima versione.

Creare workflow validati direttamente in ComfyUI e salvarli in formato API.

Workflow iniziali:

```text
panel-basic.json
panel-ipadapter.json
panel-faceid.json
panel-multi-character.json
```

Il Node.js deve caricare il JSON e modificare solamente i nodi parametrizzabili.

---

# 8. WorkflowBuilder

Creare:

```js
class WorkflowBuilder {

    loadWorkflow(name)

    setPrompt(workflow, positivePrompt)

    setNegativePrompt(workflow, negativePrompt)

    setSeed(workflow, seed)

    setSize(workflow, width, height)

    setSteps(workflow, steps)

    setCfg(workflow, cfg)

    setCharacterReference(workflow, image)

    setFaceReference(workflow, image)

    setOutputPrefix(workflow, prefix)

    build(panel)
}
```

NON assumere ID numerici fissi dei nodi senza una configurazione.

Preferire una configurazione semantica:

```json
{
    "nodes": {
        "positivePrompt": 12,
        "negativePrompt": 13,
        "seed": 15,
        "latent": 5,
        "characterReference": 21,
        "faceReference": 22,
        "saveImage": 30
    }
}
```

In questo modo se il workflow cambia è sufficiente aggiornare la configurazione.

---

# 9. Character Reference Manager

Questa è una componente fondamentale.

Struttura:

```text
characters/
└── rufus/
    ├── character.json
    └── references/
        ├── master.png
        ├── face.png
        ├── front.png
        ├── three-quarter.png
        ├── profile.png
        ├── full-body.png
        └── expressions.png
```

`character.json` deve contenere dati narrativi/fisici, non embedding AI.

Esempio:

```json
{
    "id": "rufus",
    "name": "Rufus",

    "physical": {
        "height": 182,
        "build": "athletic",
        "hair": "black short hair",
        "eyes": "green",
        "face": "square",
        "distinctiveMarks": [
            "scar above right eyebrow"
        ]
    },

    "defaultClothing": {
        "description": "black jacket, grey shirt, jeans"
    },

    "references": {
        "master": "references/master.png",
        "face": "references/face.png",
        "fullBody": "references/full-body.png"
    }
}
```

---

# 10. Memoria fisica del personaggio

NON affidarsi esclusivamente al prompt testuale.

Usare tre livelli:

```text
LEVEL 1
character.json
↓
descrizione semantica

LEVEL 2
reference images
↓
IP-Adapter

LEVEL 3
face reference
↓
FaceID / InsightFace
```

Il sistema deve poter disabilitare indipendentemente ciascun livello.

---

# 11. FaceID

FaceID deve essere trattato come componente opzionale.

La configurazione deve permettere:

```json
{
    "faceId": {
        "enabled": true,
        "weight": 0.85
    }
}
```

Non assumere che FaceID sia sempre disponibile.

Se InsightFace/modelli necessari non sono installati:

```text
WARNING
FaceID unavailable
fall back to IP-Adapter
```

La generazione non deve necessariamente fallire.

---

# 12. IP-Adapter

Utilizzare IP-Adapter per la coerenza visiva del personaggio.

Il repository ComfyUI_IPAdapter_plus documenta modelli SDXL, FaceID e relativi requisiti. FaceID richiede InsightFace e, per molti modelli, il relativo LoRA.

Usare inizialmente workflow già funzionanti e verificati manualmente in ComfyUI.

Non implementare manualmente l'algoritmo IP-Adapter dentro Node.js.

Node.js deve solo orchestrare ComfyUI.

---

# 13. Multi-character

Una vignetta può contenere:

```json
{
    "characters": [
        {
            "id": "rufus",
            "role": "main"
        },
        {
            "id": "elena",
            "role": "secondary"
        }
    ]
}
```

Il sistema deve poter associare una reference a ciascun personaggio.

Prima implementazione:

```text
max 2 characters
```

Poi estendere.

Per ogni personaggio usare:

```text
reference image
+
prompt description
+
eventuale mask
```

Non tentare di risolvere automaticamente 5-10 personaggi nella prima versione.

---

# 14. PanelPromptBuilder

Creare un builder separato.

Input:

```text
panel.json
character.json
scene.json
style.json
```

Output:

```text
positive prompt
negative prompt
```

Esempio concettuale:

```text
POSITIVE:

comic book illustration,
dramatic cinematic composition,
medium shot,
abandoned office at night,
Rufus entering through the door,
athletic 32 year old man,
short black hair,
green eyes,
square face,
black jacket,
serious expression,
dynamic pose,
clean line art,
consistent character design

NEGATIVE:

text,
speech bubble,
lettering,
caption,
watermark,
logo,
extra fingers,
deformed hands,
duplicate character,
bad anatomy
```

IMPORTANTE:

Il prompt NON deve contenere i dialoghi.

---

# 15. Stile grafico

Creare una configurazione globale:

```text
styles/
├── default.json
├── noir.json
├── realistic-comic.json
└── manga.json
```

Esempio:

```json
{
    "id": "default",
    "positive": [
        "comic book illustration",
        "clean line art",
        "cinematic lighting"
    ],
    "negative": [
        "text",
        "speech bubbles",
        "watermark"
    ]
}
```

Il personaggio non deve incorporare lo stile.

Questo permette di cambiare stile senza rigenerare la character definition.

---

# 16. Seed

Supportare:

```json
{
    "seed": 123456
}
```

Tre modalità:

```text
fixed
random
derived
```

La modalità `derived` deve essere deterministica:

```text
hash(projectId + pageId + panelId + characterIds)
```

Questo permette di rigenerare una vignetta con lo stesso seed.

---

# 17. Cache

NON rigenerare una vignetta se tutti gli input sono invariati.

Creare hash di:

```text
panel specification
character data
reference files
style
workflow
generation configuration
```

Esempio:

```text
SHA256(
    panel.json +
    character.json +
    references +
    style.json +
    workflow +
    config
)
```

Salvare:

```text
generated/.cache/{hash}.json
generated/panels/{panelId}.png
```

---

# 18. Metadata

Per ogni immagine generata salvare:

```json
{
    "panelId": "page-01-panel-03",
    "generatedAt": "...",
    "workflow": "panel-faceid",
    "seed": 123456,
    "prompt": "...",
    "negativePrompt": "...",
    "model": "...",
    "width": 1024,
    "height": 1024,
    "steps": 25,
    "cfg": 6.5,
    "characters": [
        "rufus"
    ],
    "referenceImages": [
        "characters/rufus/references/master.png"
    ]
}
```

Questo è fondamentale per la riproducibilità.

---

# 19. Struttura output

Proporre:

```text
generated/
└── issue-01/
    ├── pages/
    │   ├── page-01/
    │   │   ├── panel-01.png
    │   │   ├── panel-01.json
    │   │   ├── panel-02.png
    │   │   └── panel-02.json
    │   │
    │   └── page-02/
    │
    └── manifest.json
```

Il renderer HTML deve puntare a questi file.

---

# 20. Pipeline completa

Implementare:

```js
async function generateComic(issue) {

    await comfyui.healthCheck();

    const panels = await comicRepository.getPanels(issue);

    for (const panel of panels) {

        if (generationCache.exists(panel)) {
            continue;
        }

        const characters =
            await characterManager.load(panel.characters);

        const prompt =
            promptBuilder.build(panel, characters);

        const workflow =
            workflowBuilder.build({
                panel,
                characters,
                prompt
            });

        const result =
            await panelGenerator.generate(workflow);

        await comicRepository.attachImage(
            panel.id,
            result.imagePath
        );
    }

    return comicRenderer.render(issue);
}
```

---

# 21. Parallelizzazione

NON generare 20 immagini contemporaneamente.

Implementare una coda:

```text
GenerationQueue
```

con:

```json
{
    "concurrency": 1
}
```

Default:

```text
1
```

In futuro permettere:

```text
2
3
```

solo se l'hardware lo consente.

La GPU deve essere trattata come risorsa condivisa.

---

# 22. CLI

Aggiungere comandi:

```bash
node comic ai:status
node comic ai:check
node comic ai:test
node comic ai:generate-panel page-01-panel-01
node comic ai:generate-page 1
node comic ai:generate-issue 1
```

`ai:test` deve generare una vignetta minimale.

---

# 23. Modalità dry-run

Implementare:

```bash
node comic ai:generate-panel page-01-panel-01 --dry-run
```

Deve mostrare:

```text
Workflow
Characters
References
Prompt
Negative prompt
Seed
Model
Output
```

ma NON chiamare ComfyUI.

Questa modalità è indispensabile per debug.

---

# 24. Installazione/configurazione ComfyUI

Creare un modulo separato:

```js
ComfyUIInstaller
```

NON fare installazioni automatiche distruttive.

Prima:

```text
detect OS
detect existing ComfyUI
detect Python
detect GPU
detect CUDA availability
detect ComfyUI
```

Poi mostrare cosa manca.

L'installer può eventualmente offrire:

```text
install
update
repair
```

ma richiedere esplicita conferma per operazioni distruttive.

Non modificare Python globale dell'utente.

Preferire un ambiente Python dedicato a ComfyUI.

---

# 25. Health check

`ai:check` deve verificare:

```text
[OK] ComfyUI reachable
[OK] API available
[OK] workflow exists
[OK] checkpoint exists
[OK] IPAdapter nodes installed
[OK] IPAdapter models found
[OK] FaceID available
[OK] InsightFace available
[OK] output directory writable
```

Esempio:

```text
ComfyUI AI diagnostics

✓ Server: http://127.0.0.1:8188
✓ API
✓ SDXL checkpoint
✓ IPAdapter Plus
✓ IPAdapter model
✓ FaceID
✓ InsightFace

AI generation ready.
```

---

# 26. Gestione errori

Errori distinguibili:

```text
COMFYUI_UNAVAILABLE
WORKFLOW_NOT_FOUND
MODEL_NOT_FOUND
CUSTOM_NODE_MISSING
REFERENCE_NOT_FOUND
INVALID_WORKFLOW
QUEUE_ERROR
GENERATION_TIMEOUT
GENERATION_FAILED
OUTPUT_NOT_FOUND
```

Non restituire errori generici tipo:

```text
AI generation failed
```

senza causa.

---

# 27. Manual fallback

Ogni panel deve poter avere:

```json
{
    "image": {
        "mode": "generated",
        "path": "generated/page-01/panel-01.png"
    }
}
```

oppure:

```json
{
    "image": {
        "mode": "manual",
        "path": "assets/panels/panel-01.png"
    }
}
```

Il renderer HTML deve trattare entrambi allo stesso modo.

---

# 28. Versioning

Salvare nel manifest:

```json
{
    "generatorVersion": "1.0.0",
    "workflowVersion": "1.0.0",
    "model": "...",
    "ipAdapterVersion": "...",
    "generationConfigVersion": "..."
}
```

Una modifica del workflow deve invalidare la cache.

---

# 29. Test

Creare test automatici per:

```text
ComfyUIClient
WorkflowLoader
WorkflowBuilder
CharacterReferenceManager
PanelPromptBuilder
GenerationCache
GenerationQueue
```

Testare almeno:

1. ComfyUI offline;
2. workflow inesistente;
3. reference inesistente;
4. prompt valido;
5. dry-run;
6. cache hit;
7. cache miss;
8. timeout;
9. output mancante;
10. generation riuscita.

---

# 30. Prima milestone

NON implementare tutto subito.

Milestone 1:

```text
Node.js
  ↓
ComfyUI
  ↓
workflow semplice
  ↓
PNG
```

Milestone 2:

```text
panel.json
  ↓
prompt builder
  ↓
ComfyUI
  ↓
PNG
```

Milestone 3:

```text
character.json
+
reference.png
  ↓
IPAdapter
  ↓
PNG
```

Milestone 4:

```text
character.json
+
face.png
  ↓
FaceID
  ↓
PNG
```

Milestone 5:

```text
pagina completa
  ↓
multiple panels
  ↓
queue
  ↓
HTML
```

Milestone 6:

```text
CLI
+
cache
+
metadata
+
diagnostics
```

---

# 31. Regola architetturale fondamentale

Non fare:

```text
ComicGenerator → ComfyUI direttamente ovunque
```

Fare:

```text
ComicGenerator
      ↓
ComicAIService
      ↓
ComfyUIClient
      ↓
ComfyUI
```

In questo modo in futuro sarà possibile aggiungere:

```text
ComicAIService
      ├── ComfyUIProvider
      ├── CloudProvider
      └── MockProvider
```

senza modificare il motore del fumetto.

---

# 32. Mock provider

Implementare:

```js
class MockImageProvider {

    async generatePanel(panel) {
        return {
            success: true,
            imagePath: "...",
            mock: true
        };
    }

}
```

Questo permette di sviluppare il resto del sistema senza GPU/ComfyUI.

---

# 33. Configurazione provider

```json
{
    "ai": {
        "provider": "comfyui"
    }
}
```

Valori:

```text
comfyui
mock
```

In futuro:

```text
cloud
```

---

# 34. Non modificare l'attuale renderer

Il renderer HTML esistente deve ricevere semplicemente:

```text
panel.image.path
```

Non deve sapere:

```text
ComfyUI
IPAdapter
FaceID
Stable Diffusion
InsightFace
```

Questi dettagli appartengono esclusivamente al layer AI.

---

# 35. Character Sheet Generator futuro

Prevedere già l'API:

```js
await comicAI.generateCharacterSheet("rufus");
```

Output:

```text
master.png
front.png
profile.png
three-quarter.png
back.png
full-body.png
expressions.png
```

Ma NON implementarlo nella prima milestone.

---

# 36. Prompt di sviluppo per Trae AI

Procedere in ordine:

1. analizzare l'attuale struttura del progetto;
2. individuare parser di trama;
3. individuare modello dati delle vignette;
4. individuare struttura personaggi;
5. individuare renderer HTML;
6. NON modificare questi componenti;
7. creare il nuovo layer `ai/comfyui`;
8. implementare MockProvider;
9. implementare ComfyUIClient;
10. implementare health check;
11. importare un workflow ComfyUI funzionante;
12. implementare WorkflowBuilder;
13. implementare PanelPromptBuilder;
14. implementare IPAdapter;
15. implementare FaceID;
16. implementare cache;
17. implementare queue;
18. collegare il risultato al renderer;
19. aggiungere CLI;
20. aggiungere test.

Prima di modificare codice esistente, produrre una breve analisi delle dipendenze.

Non riscrivere componenti esistenti se è possibile integrarli tramite adapter.

---

# 37. Criterio di completamento

La feature è considerata funzionante quando:

```bash
node comic ai:check
```

restituisce ambiente pronto e:

```bash
node comic ai:generate-panel page-01-panel-01
```

produce:

```text
generated/
└── issue-01/
    └── pages/
        └── page-01/
            ├── panel-01.png
            └── panel-01.json
```

e il normale renderer del fumetto utilizza automaticamente:

```text
panel-01.png
```

senza conoscere ComfyUI.

---

# 38. Riferimenti tecnici da consultare

Documentazione ComfyUI:
https://docs.comfy.org/

Repository ufficiale ComfyUI IPAdapter Plus:
https://github.com/cubiq/ComfyUI_IPAdapter_plus

Workflow FaceID di esempio:
https://github.com/cubiq/ComfyUI_IPAdapter_plus/blob/main/examples/ipadapter_faceid.json

Prestare particolare attenzione ai requisiti dei modelli FaceID: InsightFace è necessario e molti modelli FaceID richiedono anche il LoRA associato.

---

# 39. Risultato architetturale finale

Il sistema dovrà arrivare a:

```text
                 TRAMA
                   │
                   ▼
             PANEL JSON
                   │
          ┌────────┴────────┐
          │                 │
     CHARACTERS           SCENE
          │                 │
          ▼                 ▼
   CHARACTER MEMORY    PROMPT BUILDER
          │                 │
          ├───────┬─────────┤
          │       │
      IPAdapter  FaceID
          │       │
          └───┬───┘
              ▼
           ComfyUI
              │
              ▼
          PANEL PNG
              │
              ▼
        COMIC RENDERER
              │
       ┌──────┼──────┐
       ▼      ▼      ▼
     IMAGE  BALLOON CAPTION
              │
              ▼
          FINAL COMIC
```

## Priorità

La priorità assoluta è:

**coerenza dei personaggi > qualità grafica > automazione completa.**

Il sistema deve quindi essere costruito prima per ottenere personaggi riconoscibili e ripetibili, e solo successivamente per ottimizzare velocità, upscaling, ControlNet, pose avanzate e altri miglioramenti.
