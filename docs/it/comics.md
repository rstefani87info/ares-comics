# Documentazione @ares/comics

## Scopo

`@ares/comics` espone un piccolo set di classi per renderizzare una struttura “comics” (numero → pagine → scene) su HTML tramite creazione di elementi DOM (`div`, `img`) e applicazione di style inline.

Il renderer è pensato per uso web (browser o ambienti con DOM/JSDOM) e dipende dalle utility di `@ares/web-ui` per:

- creazione e append degli elementi (`createAndAddElement`)
- applicazione di style con priorità `!important` (`setImportantStyle`)
- normalizzazione di stringhe per `id` DOM (`makeSafeDomId`)

## Installazione

Nel monorepo aReS (Yarn workspaces):

```bash
yarn add @ares/comics
```

Oppure in una workspace specifica:

```bash
yarn workspace <app> add @ares/comics
```

Dipendenze:

- `@ares/web-ui` (workspace)

## Quickstart

Esempio minimale (browser) per renderizzare un “numero” con una pagina e una scena.

```js
import { Comics } from "@ares/comics";

const root = document.getElementById("app");

const pages = [
  {
    layout: { width: "100%", height: "100vh" },
    scenes: [
      {
        image: "/assets/scene-1.png",
        style: { width: "100%", height: "100%" },
        characters: [
          { name: "Hero", style: { position: "absolute", left: "10%", top: "70%" } },
        ],
        captions: [
          { text: "Cap. 1", style: { position: "absolute", left: "12px", top: "12px" } },
        ],
        dialogues: [
          {
            text: "Ciao!",
            mode: "speech",
            style: { position: "absolute", left: "30%", top: "55%" },
          },
        ],
      },
    ],
  },
];

Comics.showNumber(
  1,
  { src: "/assets/logo.png", text: "Logo", style: { top: "12px", left: "12px", width: "160px" } },
  { src: "/assets/title.png", text: "Titolo", style: { top: "0", left: "0", width: "100%" } },
  { src: "/assets/cover.png", style: { width: "100%", height: "100%" } },
  { width: "100%", height: "100vh" },
  root,
  pages,
);
```

Note operative:

- `root` deve essere un `Element` DOM reale (il renderer usa `parent.ownerDocument`).
- gli style sono oggetti “inline style” (chiavi come `width`, `height`, `left`, `top`, ecc.).

## API pubbliche (exports)

Entrypoint: `index.js`

### `ComicsHTMLRenderer`

Renderer HTML “basso livello”.

```js
import { ComicsHTMLRenderer } from "@ares/comics";
```

Metodi:

- `showNumber(number, logo, title, cover, style, root, pages) -> HTMLDivElement`
- `showPage(page, pgNumber, root) -> HTMLDivElement`

Modello dati atteso (shape indicativa, dedotta dall’implementazione):

- `logo`, `title`, `cover`: oggetti con
  - `src` (string): URL immagine
  - `text` (string, opzionale): usato come `alt` (logo/title)
  - `style` (object, opzionale): inline style applicato all’elemento `img`
- `page`:
  - `layout` (object, opzionale): inline style applicato al contenitore della pagina
  - `scenes` (array):
    - `image` (string | { src: string }): asset immagine della scena
    - `style` (object, opzionale): inline style per il contenitore scena
    - `characters` (array, opzionale): `{ name, style }`
    - `captions` (array, opzionale): `{ text, style }`
    - `dialogues` (array, opzionale): `{ text, style, mode? }` dove `mode` viene aggiunto come classe CSS

### `ComicsProject`

Factory per un contenitore “progetto” estendibile tramite callback (create/update/delete) e renderer iniettabile.

```js
import { ComicsProject } from "@ares/comics";
```

API:

- `ComicsProject.init(options) -> ComicsProjectLike`

`options` supporta (tutte opzionali, se non diversamente specificato):

- `id`, `name`, `description`, `contextualInfo`, `characters`, `history` (dati dominio)
- callback lifecycle:
  - `onCreate(id, name, description, contextualInfo, characters, history)`
  - `onUpdate(name, description, contextualInfo, characters, history)`
  - `onDelete()`
  - `onNumberCreate(project, number, logo, title, cover, style, root, pages, description, contextualInfo, characters, history)`
  - `onNumberUpdate(project, number, logo, title, cover, style, root, pages, description, contextualInfo, characters, history)`
  - `onNumberDelete(project, number)`
  - `onPageCreate(project, pgNumber, logo, title, cover, style, root, pages)`
  - `onPageUpdate(project, pgNumber, logo, title, cover, style, root, pages)`
  - `onPageDelete(project, pgNumber)`
- `renderer` (opzionale): istanza renderer, default: renderer globale di `Comics`

### `Comics`

Facade statica con renderer condiviso.

```js
import { Comics } from "@ares/comics";
```

API:

- `Comics.showNumber(number, logo, title, cover, style, root, pages)`
- `Comics.showPage(page, pgNumber, root)`
- `Comics.initComicsContainer(options)` (wrapper su `ComicsProject.init(...)`)

## Configurazione (appSetup / config / policies)

Il modulo non legge configurazioni da `aReS.appSetup` e non usa `policies`.

## Test

Comando standard:

```bash
yarn workspace @ares/comics test
```

Nota: allo stato attuale lo script `test` del package è un placeholder e termina con errore.

## Compatibilità / Note

- Il renderer richiede un ambiente con DOM (browser o JSDOM).
- Gli style vengono applicati come inline style; alcune proprietà vengono sovrascritte con priorità `!important` (`position`, `zIndex`, `top/left`, `height`).

