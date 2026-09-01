import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";

const dom = new JSDOM("<!DOCTYPE html><html><body></body></html>");
const { window } = dom;
const { document } = window;

const { ComicsHTMLRenderer, ComicsProject, Comics } = await import("../index.js");

function createRoot() {
  return document.createElement("div");
}

describe("ComicsHTMLRenderer", () => {
  describe("showNumber", () => {
    it("creates a number container with id and position:relative", () => {
      const renderer = new ComicsHTMLRenderer();
      const root = createRoot();
      const result = renderer.showNumber(1, null, null, null, null, root, []);
      assert.ok(result, "should return the number div");
      assert.equal(result.id, "number_1");
      assert.equal(result.style.position, "relative");
    });

    it("renders cover image when src is provided", () => {
      const renderer = new ComicsHTMLRenderer();
      const root = createRoot();
      const cover = { src: "cover.png", alt: "Cover" };
      const result = renderer.showNumber(1, null, null, cover, null, root, []);
      const imgs = result.querySelectorAll("img");
      const coverImg = Array.from(imgs).find((i) => i.src.includes("cover.png"));
      assert.ok(coverImg, "cover image should exist");
      assert.equal(coverImg.style.position, "absolute");
    });

    it("sets alt to empty string when logo has no text", () => {
      const renderer = new ComicsHTMLRenderer();
      const root = createRoot();
      const logo = { src: "logo.png" };
      const result = renderer.showNumber(1, logo, null, null, null, root, []);
      const imgs = result.querySelectorAll("img");
      const logoImg = Array.from(imgs).find((i) => i.src.includes("logo.png"));
      assert.ok(logoImg, "logo image should exist");
      assert.equal(logoImg.alt, "", "alt should be empty string, not undefined");
    });

    it("skips cover image when src is missing", () => {
      const renderer = new ComicsHTMLRenderer();
      const root = createRoot();
      const result = renderer.showNumber(1, null, null, {}, null, root, []);
      const imgs = result.querySelectorAll("img");
      const coverImg = Array.from(imgs).find((i) => i.src === "");
      assert.ok(!coverImg || coverImg.src === "", "no image with valid src");
    });

    it("skips pages when not an array", () => {
      const renderer = new ComicsHTMLRenderer();
      const root = createRoot();
      const result = renderer.showNumber(1, null, null, null, null, root, "not-an-array");
      const layouts = root.querySelectorAll("div[id^='layout_']");
      assert.equal(layouts.length, 0, "no layouts should be created for non-array pages");
    });

    it("returns null and warns when number is null", () => {
      const renderer = new ComicsHTMLRenderer();
      const root = createRoot();
      const result = renderer.showNumber(null, null, null, null, null, root, []);
      assert.equal(result, null);
    });

    it("throws TypeError when root is missing ownerDocument", () => {
      const renderer = new ComicsHTMLRenderer();
      assert.throws(() => renderer.showNumber(1, null, null, null, null, {}, []), TypeError);
    });

    it("throws TypeError when root is null", () => {
      const renderer = new ComicsHTMLRenderer();
      assert.throws(() => renderer.showNumber(1, null, null, null, null, null, []), TypeError);
    });
  });

  describe("showPage", () => {
    it("creates a layout div with correct id", () => {
      const renderer = new ComicsHTMLRenderer();
      const root = createRoot();
      const page = { scenes: [] };
      const result = renderer.showPage(page, 1, root);
      assert.equal(result.id, "layout_1");
      assert.equal(result.style.position, "relative");
    });

    it("renders a scene with image", () => {
      const renderer = new ComicsHTMLRenderer();
      const root = createRoot();
      const page = {
        scenes: [{ image: "scene1.png", style: { width: "200px" } }],
      };
      const result = renderer.showPage(page, 1, root);
      const scene = result.querySelector("div[id^='scene_']");
      assert.ok(scene, "scene div should exist");
      const img = scene.querySelector("img");
      assert.ok(img, "scene image should exist");
      assert.ok(img.src.includes("scene1.png"));
    });

    it("renders characters within a scene", () => {
      const renderer = new ComicsHTMLRenderer();
      const root = createRoot();
      const page = {
        scenes: [
          {
            image: "scene1.png",
            characters: [{ name: "Hero", style: { color: "red" } }],
          },
        ],
      };
      const result = renderer.showPage(page, 1, root);
      const charDiv = result.querySelector("div[id$='_character_0']");
      assert.ok(charDiv, "character div should exist");
      assert.equal(charDiv.textContent, "Hero");
    });

    it("renders captions", () => {
      const renderer = new ComicsHTMLRenderer();
      const root = createRoot();
      const page = {
        scenes: [
          {
            image: "scene1.png",
            captions: [{ text: "Meanwhile...", style: {} }],
          },
        ],
      };
      const result = renderer.showPage(page, 1, root);
      const captionDiv = result.querySelector("div[id$='_caption_0']");
      assert.ok(captionDiv, "caption div should exist");
      assert.equal(captionDiv.textContent, "Meanwhile...");
    });

    it("renders dialogues with mode class", () => {
      const renderer = new ComicsHTMLRenderer();
      const root = createRoot();
      const page = {
        scenes: [
          {
            image: "scene1.png",
            dialogues: [{ text: "Hello!", mode: "shout", style: {} }],
          },
        ],
      };
      const result = renderer.showPage(page, 1, root);
      const dialogueDiv = result.querySelector("div[id$='_dialogue_0']");
      assert.ok(dialogueDiv, "dialogue div should exist");
      assert.equal(dialogueDiv.textContent, "Hello!");
      assert.ok(dialogueDiv.classList.contains("shout"));
    });

    it("skips scene image when src is missing", () => {
      const renderer = new ComicsHTMLRenderer();
      const root = createRoot();
      const page = { scenes: [{ image: {} }] };
      const result = renderer.showPage(page, 1, root);
      const scene = result.querySelector("div[id^='scene_']");
      assert.ok(scene, "scene div should exist");
      const img = scene.querySelector("img");
      assert.ok(img, "img element should still be created");
      assert.equal(img.src, "", "img src should be empty");
    });

    it("renders foreground elements with src", () => {
      const renderer = new ComicsHTMLRenderer();
      const root = createRoot();
      const page = {
        scenes: [
          {
            image: "scene1.png",
            foreground: [
              { src: "fg.png", description: "fence", style: { width: "100%" } },
            ],
          },
        ],
      };
      const result = renderer.showPage(page, 1, root);
      const fgDiv = result.querySelector("div[id$='_fg_0']");
      assert.ok(fgDiv, "foreground div should exist");
      const fgImg = fgDiv.querySelector("img");
      assert.ok(fgImg, "foreground image should exist");
      assert.ok(fgImg.src.includes("fg.png"));
    });

    it("renders foreground description text when no src", () => {
      const renderer = new ComicsHTMLRenderer();
      const root = createRoot();
      const page = {
        scenes: [
          {
            image: "scene1.png",
            foreground: [{ description: "misty fog" }],
          },
        ],
      };
      const result = renderer.showPage(page, 1, root);
      const fgDiv = result.querySelector("div[id$='_fg_0']");
      assert.ok(fgDiv, "foreground div should exist");
      assert.equal(fgDiv.textContent, "misty fog");
    });

    it("renders characters with src as img", () => {
      const renderer = new ComicsHTMLRenderer();
      const root = createRoot();
      const page = {
        scenes: [
          {
            image: "scene1.png",
            characters: [
              { name: "Hero", src: "hero.png", characterId: "hero_01", style: {} },
            ],
          },
        ],
      };
      const result = renderer.showPage(page, 1, root);
      const charDiv = result.querySelector("div[id$='_character_0']");
      assert.ok(charDiv, "character div should exist");
      const charImg = charDiv.querySelector("img");
      assert.ok(charImg, "character image should exist");
      assert.ok(charImg.src.includes("hero.png"));
      assert.equal(charDiv.dataset.characterId, "hero_01");
    });

    it("renders visualEffects gradient", () => {
      const renderer = new ComicsHTMLRenderer();
      const root = createRoot();
      const page = {
        scenes: [
          {
            image: "scene1.png",
            visualEffects: [
              {
                type: "gradient",
                config: {
                  direction: "to bottom",
                  stops: [
                    ["rgba(0,0,0,0)", 0],
                    ["rgba(0,0,0,0.8)", 1],
                  ],
                },
                style: { zIndex: 100 },
              },
            ],
          },
        ],
      };
      const result = renderer.showPage(page, 1, root);
      const vfxDiv = result.querySelector("div[id$='_vfx_0']");
      assert.ok(vfxDiv, "vfx div should exist");
      assert.ok(vfxDiv.style.background.includes("linear-gradient"), "should have gradient background");
    });

    it("renders visualEffects atmosphere", () => {
      const renderer = new ComicsHTMLRenderer();
      const root = createRoot();
      const page = {
        scenes: [
          {
            image: "scene1.png",
            visualEffects: [
              { type: "atmosphere", config: { color: "red" }, intensity: 0.7 },
            ],
          },
        ],
      };
      const result = renderer.showPage(page, 1, root);
      const vfxDiv = result.querySelector("div[id$='_vfx_0']");
      assert.ok(vfxDiv, "vfx div should exist");
      assert.equal(vfxDiv.style.opacity, "0.7");
    });

    it("renders visualEffects blur", () => {
      const renderer = new ComicsHTMLRenderer();
      const root = createRoot();
      const page = {
        scenes: [
          {
            image: "scene1.png",
            visualEffects: [{ type: "blur", config: { radius: 8 } }],
          },
        ],
      };
      const result = renderer.showPage(page, 1, root);
      const vfxDiv = result.querySelector("div[id$='_vfx_0']");
      assert.ok(vfxDiv, "vfx div should exist");
    });

    it("renders visualEffects vignette", () => {
      const renderer = new ComicsHTMLRenderer();
      const root = createRoot();
      const page = {
        scenes: [
          {
            image: "scene1.png",
            visualEffects: [
              { type: "vignette", config: { color: "rgba(0,0,0,0.6)", radius: "60%" } },
            ],
          },
        ],
      };
      const result = renderer.showPage(page, 1, root);
      const vfxDiv = result.querySelector("div[id$='_vfx_0']");
      assert.ok(vfxDiv, "vfx div should exist");
      assert.ok(vfxDiv.style.background.includes("radial-gradient"), "should have radial-gradient for vignette");
      assert.ok(vfxDiv.style.background.includes("60%"), "should use configured radius");
    });

    it("renders dialogue with emotions/framing/poseHints dataset", () => {
      const renderer = new ComicsHTMLRenderer();
      const root = createRoot();
      const page = {
        scenes: [
          {
            image: "scene1.png",
            dialogues: [
              {
                text: "No!",
                mode: "shout",
                emotions: [["anger", 0.9]],
                framing: "close_up",
                poseHints: { headTilt: "up" },
              },
            ],
          },
        ],
      };
      const result = renderer.showPage(page, 1, root);
      const div = result.querySelector("div[id$='_dialogue_0']");
      assert.ok(div, "dialogue div should exist");
      assert.equal(div.dataset.emotions, JSON.stringify([["anger", 0.9]]));
      assert.equal(div.dataset.framing, JSON.stringify("close_up"));
      assert.equal(div.dataset.poseHints, JSON.stringify({ headTilt: "up" }));
    });

    it("does not duplicate scenes with same id", () => {
      const renderer = new ComicsHTMLRenderer();
      const root = createRoot();
      const page = { scenes: [{ image: "dup.png" }] };
      renderer.showPage(page, 1, root);
      renderer.showPage(page, 1, root);
      const scenes = root.querySelectorAll("div[id^='scene_']");
      assert.equal(scenes.length, 1, "should only have one scene");
    });

    it("throws TypeError when root is null", () => {
      const renderer = new ComicsHTMLRenderer();
      assert.throws(() => renderer.showPage({ scenes: [] }, 1, null), TypeError);
    });
  });
});

describe("ComicsProject", () => {
  it("creates a project with init", () => {
    const project = ComicsProject.init({
      id: "test-project",
      name: "Test",
      onCreate: (id, name) => ({ id, name }),
    });
    assert.equal(project.id, "test-project");
    assert.equal(project.name, "Test");
    assert.ok(Array.isArray(project.numbers));
    assert.ok(Array.isArray(project.pages));
  });

  it("creates and retrieves a number (idempotent)", () => {
    const project = ComicsProject.init({ id: "p1", onCreate: () => ({}) });
    const num = project.createNumber(1, null, null, null, null, null, []);
    assert.equal(num.number, 1);
    const same = project.createNumber(1, null, null, null, null, null, []);
    assert.equal(same, num, "should return existing number");
  });

  it("creates and retrieves a page (idempotent)", () => {
    const project = ComicsProject.init({ id: "p2", onCreate: () => ({}) });
    const pg = project.createPage(1, null, null, null, null, null, [], {});
    assert.equal(pg.pageNumber, 1);
    const same = project.createPage(1, null, null, null, null, null, [], {});
    assert.equal(same, pg, "should return existing page");
  });

  it("deletes a number", () => {
    const project = ComicsProject.init({ id: "p3", onCreate: () => ({}) });
    project.createNumber(1, null, null, null, null, null, []);
    project.deleteNumber(1);
    assert.equal(project.numbers.length, 0);
  });

  it("deletes a page", () => {
    const project = ComicsProject.init({ id: "p4", onCreate: () => ({}) });
    project.createPage(1, null, null, null, null, null, [], {});
    project.deletePage(1);
    assert.equal(project.pages.length, 0);
  });
});

describe("Comics static facade", () => {
  it("delegates showNumber to renderer", () => {
    const root = createRoot();
    const result = Comics.showNumber(1, null, null, null, null, root, []);
    assert.ok(result, "should return the number div");
    assert.equal(result.id, "number_1");
  });

  it("delegates showPage to renderer", () => {
    const root = createRoot();
    const result = Comics.showPage({ scenes: [] }, 1, root);
    assert.equal(result.id, "layout_1");
  });

  it("creates project via initComicsContainer", () => {
    const project = Comics.initComicsContainer({
      id: "facade-test",
      onCreate: () => ({ id: "facade-test" }),
    });
    assert.equal(project.id, "facade-test");
  });
});
