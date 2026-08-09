# @ares/comics Documentation

## Purpose

`@ares/comics` exposes a small set of classes to render a “comics” structure (issue → pages → scenes) to HTML by creating DOM elements (`div`, `img`) and applying inline styles.

The renderer is intended for web usage (browser or environments with DOM/JSDOM) and relies on `@ares/web-ui` utilities for:

- DOM element creation + append (`createAndAddElement`)
- `!important` style application (`setImportantStyle`)
- safe DOM id normalization (`makeSafeDomId`)

## Installation

In the aReS monorepo (Yarn workspaces):

```bash
yarn add @ares/comics
```

Or inside a specific workspace:

```bash
yarn workspace <app> add @ares/comics
```

Dependencies:

- `@ares/web-ui` (workspace)

## Quickstart

Minimal browser example that renders an “issue” with one page and one scene.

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
          { text: "Ch. 1", style: { position: "absolute", left: "12px", top: "12px" } },
        ],
        dialogues: [
          {
            text: "Hello!",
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
  { src: "/assets/title.png", text: "Title", style: { top: "0", left: "0", width: "100%" } },
  { src: "/assets/cover.png", style: { width: "100%", height: "100%" } },
  { width: "100%", height: "100vh" },
  root,
  pages,
);
```

Operational notes:

- `root` must be a real DOM `Element` (the renderer uses `parent.ownerDocument`).
- styles are plain inline style objects (keys like `width`, `height`, `left`, `top`, etc.).

## Public API (exports)

Entrypoint: `index.js`

### `ComicsHTMLRenderer`

Low-level HTML renderer.

```js
import { ComicsHTMLRenderer } from "@ares/comics";
```

Methods:

- `showNumber(number, logo, title, cover, style, root, pages) -> HTMLDivElement`
- `showPage(page, pgNumber, root) -> HTMLDivElement`

Expected model shapes (indicative, derived from the implementation):

- `logo`, `title`, `cover`: objects with
  - `src` (string): image URL
  - `text` (string, optional): used as `alt` (logo/title)
  - `style` (object, optional): inline style applied to the `img`
- `page`:
  - `layout` (object, optional): inline style for the page container
  - `scenes` (array):
    - `image` (string | { src: string }): scene image asset
    - `style` (object, optional): inline style for the scene container
    - `characters` (array, optional): `{ name, style }`
    - `captions` (array, optional): `{ text, style }`
    - `dialogues` (array, optional): `{ text, style, mode? }` where `mode` is added as a CSS class

### `ComicsProject`

Factory for an extensible “project” container via callbacks (create/update/delete) and an injectable renderer.

```js
import { ComicsProject } from "@ares/comics";
```

API:

- `ComicsProject.init(options) -> ComicsProjectLike`

`options` supports (all optional unless stated otherwise):

- `id`, `name`, `description`, `contextualInfo`, `characters`, `history` (domain data)
- lifecycle callbacks:
  - `onCreate(id, name, description, contextualInfo, characters, history)`
  - `onUpdate(name, description, contextualInfo, characters, history)`
  - `onDelete()`
  - `onNumberCreate(project, number, logo, title, cover, style, root, pages, description, contextualInfo, characters, history)`
  - `onNumberUpdate(project, number, logo, title, cover, style, root, pages, description, contextualInfo, characters, history)`
  - `onNumberDelete(project, number)`
  - `onPageCreate(project, pgNumber, logo, title, cover, style, root, pages)`
  - `onPageUpdate(project, pgNumber, logo, title, cover, style, root, pages)`
  - `onPageDelete(project, pgNumber)`
- `renderer` (optional): renderer instance, default: `Comics` global renderer

### `Comics`

Static facade with a shared renderer.

```js
import { Comics } from "@ares/comics";
```

API:

- `Comics.showNumber(number, logo, title, cover, style, root, pages)`
- `Comics.showPage(page, pgNumber, root)`
- `Comics.initComicsContainer(options)` (wrapper around `ComicsProject.init(...)`)

## Configuration (appSetup / config / policies)

This module does not read from `aReS.appSetup` and does not use `policies`.

## Tests

Standard command:

```bash
yarn workspace @ares/comics test
```

Note: currently the package `test` script is a placeholder and exits with an error.

## Compatibility / Notes

- Requires a DOM-capable environment (browser or JSDOM).
- Styles are applied inline; some properties are forced with `!important` (`position`, `zIndex`, `top/left`, `height`).

