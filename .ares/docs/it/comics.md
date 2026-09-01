# Documentazione @ares/comics

## Scopo

`@ares/comics` fornisce un renderer HTML minimale per contenuti strutturati come fumetto:

- numero
- pagina
- scena
- personaggi
- didascalie
- dialoghi

Il modulo e' pensato per ambienti web e lavora direttamente sul DOM. Non estende il runtime aReS tramite `aReS.include(...)`, non registra servizi, e non legge configurazioni applicative da `appSetup`.

Le dipendenze operative reali sono le utility di `@ares/web-ui`, usate per:

- creare e appendere elementi DOM
- applicare stili inline con priorita' `!important`
- derivare identificativi DOM sicuri

## Installazione

Nel monorepo aReS:

```bash
yarn add @ares/comics
```

In una workspace specifica:

```bash
yarn workspace <app> add @ares/comics
```

Dipendenze runtime:

- `@ares/web-ui`
- `@ares/ai-3rd-party` - Generazione immagini (ComfyUI)
- `@ares/story-character` - Gestione dati personaggio e generazione schede
- `@ares/story-character-2d` - Schema identikit personaggio

## Architettura

### Generazione Immagini (spostato in `@ares/ai-3rd-party`)

Il sistema generalizzato di generazione immagini basato su ComfyUI e' stato spostato in `@ares/ai-3rd-party/image-generation/comfyui`:

```javascript
import {
  ComfyUIClient,
  WorkflowBuilder,
  MockImageProvider,
  PanelPromptBuilder,
  ScenePromptBuilder,
  GenerationQueue,
  GenerationCache,
  PromptSerializer
} from "@ares/ai-3rd-party/image-generation/comfyui";
```

Componenti specifici di comics rimangono in `@ares/comics/ai/comfyui`:
- `ComfyUIHealth` - Diagnostica e auto-riparazione ComfyUI
- `PanelGenerator` - Generazione ad alto livello pannelli/layer scena
- `SceneSpecSchema`, `PanelSpecSchema`, `DialogueEmotionSchema` - Schema di validazione specifici comics

### Sistema Personaggi (spostato in `@ares/story-character`)

Gestione reference personaggio e generazione schede:

```javascript
import { CharacterReferenceManager, CharacterSheetGenerator } from "@ares/story-character";
```

### Schema Identikit (spostato in `@ares/story-character-2d`)

Validazione identikit personaggio e definizione angoli:

```javascript
import { CharacterIdentikitSchema, ANGLES } from "@ares/story-character-2d";
```

## Quickstart

Esempio minimale di rendering di un numero con una pagina e una scena:

```js
import { Comics } from "@ares/comics";

const root = document.getElementById("app");

const pages = [
  {
    layout: {
      width: "100%",
      height: "100vh",
    },
    scenes: [
      {
        image: {
          src: "/assets/scene-1.png",
          style: {
            width: "100%",
            height: "100%",
          },
        },
        style: {
          width: "100%",
          height: "100%",
        },
        characters: [
          {
            name: "Hero",
            style: {
              position: "absolute",
              left: "10%",
              top: "70%",
            },
          },
        ],
        captions: [
          {
            text: "Capitolo 1",
            style: {
              position: "absolute",
              left: "12px",
              top: "12px",
            },
          },
        ],
        dialogues: [
          {
            text: "Ciao!",
            mode: "speech",
            style: {
              position: "absolute",
              left: "30%",
              top: "55%",
            },
          },
        ],
      },
    ],
  },
];

Comics.showNumber(
  1,
  {
    src: "/assets/logo.png",
    text: "Logo",
    style: { top: "12px", left: "12px", width: "160px" },
  },
  {
    src: "/assets/title.png",
    text: "Titolo",
    style: { top: "0", left: "0", width: "100%" },
  },
  {
    src: "/assets/cover.png",
    style: { width: "100%", height: "100%" },
  },
  {
    width: "100%",
    height: "100vh",
  },
  root,
  pages,
);
```

Note operative:

- `root` deve essere un elemento DOM reale.
- il renderer crea `div` e `img` e applica stili inline.
- `pages` e `scenes` sono trattati come collezioni opzionali; in assenza di array validi il rendering degrada in modo parziale.

## API pubbliche (exports)

Entrypoint pubblico stabile:

- `index.js`

Export root:

```js
import { Comics, ComicsHTMLRenderer, ComicsProject } from "@ares/comics";
```

Il modulo non dichiara subpath pubblici aggiuntivi in `package.json`.

### `ComicsHTMLRenderer`

Renderer HTML di basso livello.

Metodi pubblici:

- `showNumber(number, logo, title, cover, style, root, pages)`
- `showPage(page, pgNumber, root)`

Comportamento:

- `showNumber(...)` crea un contenitore del numero, aggiunge cover, logo, title e renderizza tutte le pagine passate in input.
- `showPage(...)` crea il layout della pagina e renderizza ogni scena come contenitore con immagine, personaggi, didascalie e dialoghi.
- `showPage(...)` evita di creare una scena duplicata se nel layout esiste gia' un `div` con lo stesso `id`.

Shape dati supportati, dedotti dal contract implementato:

### Modello `logo` / `title` / `cover`

```js
{
  src: string,
  text?: string,
  style?: object
}
```

Note:

- `text` viene usato come `alt` per `logo` e `title`.
- `cover` usa `src` e `style`; non imposta `alt`.

### Modello `page`

```js
{
  layout?: object,
  scenes?: Scene[]
}
```

### Modello `scene`

```js
{
  image?: string | {
    src: string,
    alt?: string,
    style?: object
  },
  style?: object,
  characters?: Array<{ name?: string, style?: object }>,
  captions?: Array<{ text?: string, style?: object }>,
  dialogues?: Array<{ text?: string, mode?: string, style?: object }>
}
```

Note:

- se `image` e' una stringa, viene trattata come `src`.
- se `dialogues[].mode` e' valorizzato, viene aggiunto come classe CSS al contenitore del dialogo.
- gli `id` delle scene vengono derivati dall'immagine o dall'indice, tramite `makeSafeDomId(...)`.

### `ComicsProject`

Factory per un contenitore dominio/rendering estendibile tramite callback.

API pubblica:

- `ComicsProject.init(options)`

`options` supporta:

- `id`
- `name`
- `description`
- `contextualInfo`
- `characters`
- `history`
- `renderer`
- callback lifecycle:
  - `onCreate(id, name, description, contextualInfo, characters, history)`
  - `onUpdate(...args)`
  - `onDelete(...args)`
  - `onNumberCreate(project, number, logo, title, cover, style, root, pages, description, contextualInfo, characters, history)`
  - `onNumberUpdate(project, number, logo, title, cover, style, root, pages, description, contextualInfo, characters, history)`
  - `onNumberDelete(project, number)`
  - `onPageCreate(project, pageNumber, logo, title, cover, style, root, pages, page)`
  - `onPageUpdate(project, pageNumber, logo, title, cover, style, root, pages, page)`
  - `onPageDelete(project, pageNumber)`

L'oggetto restituito da `init(...)` viene portato sul prototype di `ComicsProject` e arricchito con:

- `renderer`
- `numbers`
- `pages`
- `createNumber(...)`
- `updateNumber(...)`
- `deleteNumber(...)`
- `createPage(...)`
- `updatePage(...)`
- `deletePage(...)`
- `update(...)`
- `delete(...)`

Nota di compatibilita':

- il contract esposto e' documentato per come appare nell'entrypoint attuale; alcune parti dell'implementazione richiedono hardening runtime prima di poter essere considerate pienamente stabili in produzione.

### `Comics`

Facade statica del modulo.

API pubblica:

- `Comics.renderer`
- `Comics.showNumber(number, logo, title, cover, style, root, pages)`
- `Comics.showPage(page, pgNumber, root)`
- `Comics.initComicsContainer(options)`

`Comics.initComicsContainer(...)` e' un wrapper su `ComicsProject.init(...)` che usa il renderer condiviso di modulo quando non ne viene fornito uno esplicito.

## Configurazione (appSetup / config / policies)

Il modulo non legge chiavi da `appSetup.config` e non usa `appSetup.policies`.

Non sono presenti fallback legacy da documentare.

## Test

Comando consigliato:

```bash
yarn workspace @ares/comics test
```

Stato attuale:

- suite di smoke test con JSDOM (`__tests__/smoke.test.js`)
- 23 test che coprono: validazione input, rendering numeri/pagine/scene, personaggi, didascalie, dialoghi, idempotenza, facade statica
- il package espone lo script `test` con `node --test __tests__/smoke.test.js`

## Note

Compatibilita':

- richiede un ambiente con DOM disponibile
- e' adatto a browser o ambienti di test con JSDOM

Validazione runtime:

- `root` deve avere `ownerDocument`; in assenza viene lanciato `TypeError`
- `pages` e `scenes` sono trattati come array opzionali; in assenza di array validi il rendering degrada in modo parziale
- le immagini con `src` mancante o vuoto vengono scartate con `console.warn`
