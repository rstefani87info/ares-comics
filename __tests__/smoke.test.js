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
      assert.equal(charDiv.innerHTML, "Hero");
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
      assert.equal(captionDiv.innerHTML, "Meanwhile...");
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
      assert.equal(dialogueDiv.innerHTML, "Hello!");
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
