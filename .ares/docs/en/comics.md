# @ares/comics Documentation

## Purpose

`@ares/comics` provides a minimal HTML renderer for comics-oriented content:

- issue
- page
- scene
- character
- caption
- dialogue

The module is designed for web environments and works directly against the DOM. It does not extend the aReS runtime via `aReS.include(...)`, does not register services, and does not read application configuration from `appSetup`.

Its real runtime dependency is `@ares/web-ui`, used to:

- create and append DOM elements
- apply inline styles with `!important`
- generate safe DOM ids

## Installation

In the aReS monorepo:

```bash
yarn add @ares/comics
```

Inside a specific workspace:

```bash
yarn workspace <app> add @ares/comics
```

Runtime dependencies:

- `@ares/web-ui`
- `@ares/ai-3rd-party` - Image generation (ComfyUI)
- `@ares/story-character` - Character data management and sheet generation
- `@ares/story-character-2d` - Character identikit schema

## Architecture

### Image Generation (moved to `@ares/ai-3rd-party`)

The generalized ComfyUI-based image generation system has been moved to `@ares/ai-3rd-party/image-generation/comfyui`:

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

Comics-specific components remain in `@ares/comics/ai/comfyui`:
- `ComfyUIHealth` - ComfyUI diagnostics and auto-repair
- `PanelGenerator` - High-level panel/scene layer generation
- `SceneSpecSchema`, `PanelSpecSchema`, `DialogueEmotionSchema` - Comics-specific validation schemas

### Character System (moved to `@ares/story-character`)

Character reference management and sheet generation:

```javascript
import { CharacterReferenceManager, CharacterSheetGenerator } from "@ares/story-character";
```

### Identikit Schema (moved to `@ares/story-character-2d`)

Character identikit validation and angle definitions:

```javascript
import { CharacterIdentikitSchema, ANGLES } from "@ares/story-character-2d";
```

## Quickstart

Minimal example that renders an issue with one page and one scene:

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
            text: "Chapter 1",
            style: {
              position: "absolute",
              left: "12px",
              top: "12px",
            },
          },
        ],
        dialogues: [
          {
            text: "Hello!",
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
    text: "Title",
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

Operational notes:

- `root` must be a real DOM element.
- the renderer creates `div` and `img` nodes and applies inline styles.
- `pages` and `scenes` are treated as optional collections; when invalid arrays are not provided, rendering degrades partially.

## Public API (exports)

Stable public entrypoint:

- `index.js`

Root exports:

```js
import { Comics, ComicsHTMLRenderer, ComicsProject } from "@ares/comics";
```

The package does not currently declare additional public subpaths in `package.json`.

### `ComicsHTMLRenderer`

Low-level HTML renderer.

Public methods:

- `showNumber(number, logo, title, cover, style, root, pages)`
- `showPage(page, pgNumber, root)`

Behavior:

- `showNumber(...)` creates an issue container, adds cover, logo, title, and renders all pages passed in input.
- `showPage(...)` creates the page layout and renders each scene as a container with image, characters, captions, and dialogues.
- `showPage(...)` avoids creating a duplicated scene when the layout already contains a `div` with the same `id`.

Supported data shapes, derived from the implemented contract:

### `logo` / `title` / `cover` model

```js
{
  src: string,
  text?: string,
  style?: object
}
```

Notes:

- `text` is used as `alt` for `logo` and `title`.
- `cover` uses `src` and `style`; it does not set `alt`.

### `page` model

```js
{
  layout?: object,
  scenes?: Scene[]
}
```

### `scene` model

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

Notes:

- when `image` is a string, it is treated as `src`.
- when `dialogues[].mode` is set, it is added as a CSS class to the dialogue container.
- scene ids are derived from the image or index through `makeSafeDomId(...)`.

### `ComicsProject`

Factory for a domain/rendering container extensible through callbacks.

Public API:

- `ComicsProject.init(options)`

`options` supports:

- `id`
- `name`
- `description`
- `contextualInfo`
- `characters`
- `history`
- `renderer`
- lifecycle callbacks:
  - `onCreate(id, name, description, contextualInfo, characters, history)`
  - `onUpdate(...args)`
  - `onDelete(...args)`
  - `onNumberCreate(project, number, logo, title, cover, style, root, pages, description, contextualInfo, characters, history)`
  - `onNumberUpdate(project, number, logo, title, cover, style, root, pages, description, contextualInfo, characters, history)`
  - `onNumberDelete(project, number)`
  - `onPageCreate(project, pageNumber, logo, title, cover, style, root, pages, page)`
  - `onPageUpdate(project, pageNumber, logo, title, cover, style, root, pages, page)`
  - `onPageDelete(project, pageNumber)`

The object returned by `init(...)` is moved onto the `ComicsProject` prototype and enriched with:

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

Compatibility note:

- the exposed contract is documented as it appears in the current entrypoint; parts of the implementation still need runtime hardening before being considered fully production-stable.

### `Comics`

Static facade for the module.

Public API:

- `Comics.renderer`
- `Comics.showNumber(number, logo, title, cover, style, root, pages)`
- `Comics.showPage(page, pgNumber, root)`
- `Comics.initComicsContainer(options)`

`Comics.initComicsContainer(...)` is a wrapper over `ComicsProject.init(...)` that uses the shared module renderer when none is explicitly provided.

## Configuration (appSetup / config / policies)

This module does not read keys from `appSetup.config` and does not use `appSetup.policies`.

There are no legacy fallbacks to document.

## Tests

Recommended command:

```bash
yarn workspace @ares/comics test
```

Current status:

- JSDOM smoke test suite (`__tests__/smoke.test.js`)
- 23 tests covering: input validation, number/page/scene rendering, characters, captions, dialogues, idempotency, static facade
- the package exposes a working `test` script: `node --test __tests__/smoke.test.js`

## Notes

Compatibility:

- requires a DOM-capable environment
- suitable for browser or JSDOM-based tests

Runtime validation:

- `root` must have `ownerDocument`; a `TypeError` is thrown otherwise
- `pages` and `scenes` are treated as optional collections; when invalid arrays are not provided, rendering degrades partially
- images with missing or empty `src` are skipped with `console.warn`
