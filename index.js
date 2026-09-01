/**
 * @author Roberto Stefani
 **/
import {
  setImportantStyle,
  createAndAddElement,
  makeSafeDomId,
} from "@ares/web-ui/html5.js";

export * from "./ai/index.js";

function validateRoot(root, context) {
  if (!root || !root.ownerDocument) {
    throw new TypeError(`@ares/comics ${context}: root element with ownerDocument is required`);
  }
}

function isNonEmptyString(v) {
  return typeof v === "string" && v.length > 0;
}

function createImage(img, src, context) {
  if (!isNonEmptyString(src)) {
    console.warn(`@ares/comics ${context}: missing image src, skipping image creation`);
    return null;
  }
  img.src = src;
  return img;
}

export class ComicsHTMLRenderer {
  constructor() {
    this.sceneBackgroundZIndex = 1000;
    this.sceneCharacterZIndex = 100;
    this.sceneTextZIndex = 200;
  }

  static extractPositionFromElement(element) {
    if (!element) return null;
    const style = element.style;
    return {
      top: style.top || null,
      left: style.left || null,
      right: style.right || null,
      bottom: style.bottom || null,
      width: style.width || null,
      height: style.height || null,
      zIndex: style.zIndex || null,
      opacity: style.opacity || null,
      transform: style.transform || null,
      position: style.position || null,
    };
  }

  static extractResourceData(element) {
    if (!element) return null;
    const pos = ComicsHTMLRenderer.extractPositionFromElement(element);
    return {
      position: pos,
      dataset: { ...element.dataset },
      classes: Array.from(element.classList),
    };
  }

  showNumber(number, logo, title, cover, style, root, pages) {
    validateRoot(root, "showNumber");
    if (number == null) {
      console.warn("@ares/comics showNumber: number is required, skipping");
      return null;
    }
    const safePages = Array.isArray(pages) ? pages : [];
    const div = createAndAddElement("div", `number_${number}`, style, root);
    div.innerHTML = "";
    setImportantStyle(div, "position", "relative");

    let zIndex = this.sceneBackgroundZIndex;
    const imgBack = createAndAddElement("img", null, cover?.style, div);
    if (createImage(imgBack, cover?.src, "showNumber:cover")) {
      setImportantStyle(imgBack, "position", "absolute");
      if (!imgBack.style.top && !imgBack.style.bottom) setImportantStyle(imgBack, "top", "0");
      if (!imgBack.style.left && !imgBack.style.right) setImportantStyle(imgBack, "left", "0");
      setImportantStyle(imgBack, "zIndex", `${zIndex}`);
      if (!imgBack.style.width) setImportantStyle(imgBack, "width", "100%");
      if (!imgBack.style.height) setImportantStyle(imgBack, "height", "100%");
      if (!imgBack.style.objectFit) setImportantStyle(imgBack, "objectFit", "cover");
      zIndex++;
    }

    const imgLogo = createAndAddElement("img", null, logo?.style, div);
    if (createImage(imgLogo, logo?.src, "showNumber:logo")) {
      imgLogo.alt = logo?.text ?? "";
      setImportantStyle(imgLogo, "position", "absolute");
      setImportantStyle(imgLogo, "zIndex", `${zIndex}`);
      zIndex++;
    }

    const imgTitle = createAndAddElement("img", null, title?.style, div);
    if (createImage(imgTitle, title?.src, "showNumber:title")) {
      imgTitle.alt = title?.text ?? "";
      setImportantStyle(imgTitle, "position", "absolute");
      if (!imgTitle.style.top && !imgTitle.style.bottom) setImportantStyle(imgTitle, "top", "0");
      if (!imgTitle.style.left && !imgTitle.style.right) setImportantStyle(imgTitle, "left", "0");
      setImportantStyle(imgTitle, "zIndex", `${zIndex}`);
      if (!imgTitle.style.width) setImportantStyle(imgTitle, "width", "100%");
      if (!imgTitle.style.height) setImportantStyle(imgTitle, "height", "100%");
      zIndex++;
    }

    const numberDiv = createAndAddElement("div", null, null, div);
    numberDiv.textContent = number;
    setImportantStyle(numberDiv, "position", "absolute");
    setImportantStyle(numberDiv, "top", "0");
    setImportantStyle(numberDiv, "left", "0");
    setImportantStyle(numberDiv, "zIndex", `${zIndex}`);
    setImportantStyle(numberDiv, "height", "100%");

    safePages.forEach((p, index) => {
      this.showPage(p, index + 1, div);
    });

    return div;
  }

  showPage(page, pgNumber, root) {
    validateRoot(root, "showPage");
    const { layout, scenes } = page ?? {};
    const safeScenes = Array.isArray(scenes) ? scenes : [];
    const layoutId = `layout_${pgNumber}`;
    const layoutDiv =
      root.querySelector(`div#${layoutId}`) ??
      createAndAddElement("div", layoutId, layout, root);
    if (!layoutDiv.style.position) setImportantStyle(layoutDiv, "position", "relative");
    if (!layoutDiv.style.zIndex) setImportantStyle(layoutDiv, "zIndex", "2000");

    safeScenes.forEach((s, index) => {
      const imageConfig = s.image && typeof s.image === "object" ? s.image : undefined;
      const imageSrc = typeof s.image === "string" ? s.image : imageConfig?.src;
      const sceneId = `scene_${makeSafeDomId(imageSrc ?? index)}`;
      const existingScene = layoutDiv.querySelector(`div#${sceneId}`);
      if (existingScene) return;

      const sceneZIndex = index * this.sceneBackgroundZIndex;
      const scene = createAndAddElement("div", sceneId, s.style, layoutDiv);
      setImportantStyle(scene, "position", "relative");

      const img = createAndAddElement("img", null, imageConfig?.style, scene);
      if (createImage(img, imageSrc, `showPage:${sceneId}`)) {
        if (imageConfig?.alt) img.alt = imageConfig.alt;
        setImportantStyle(img, "position", "absolute");
        setImportantStyle(img, "top", "0");
        setImportantStyle(img, "left", "0");
        setImportantStyle(img, "zIndex", `${sceneZIndex}`);
        if (!img.style.width) setImportantStyle(img, "width", "100%");
        if (!img.style.height) setImportantStyle(img, "height", "100%");
        if (!img.style.objectFit) setImportantStyle(img, "objectFit", "cover");
      }

      s.foreground?.forEach((fg, fgindex) => {
        const fgZIndex = (fg.zIndex ?? 50) + sceneZIndex;
        const fgDiv = createAndAddElement("div", `${sceneId}_fg_${fgindex}`, fg.style, scene);
        setImportantStyle(fgDiv, "position", "absolute");
        if (fg.style?.top) setImportantStyle(fgDiv, "top", fg.style.top);
        if (fg.style?.left) setImportantStyle(fgDiv, "left", fg.style.left);
        if (fg.style?.right) setImportantStyle(fgDiv, "right", fg.style.right);
        if (fg.style?.bottom) setImportantStyle(fgDiv, "bottom", fg.style.bottom);
        setImportantStyle(fgDiv, "zIndex", `${fgZIndex}`);
        if (fg.src) {
          const fgImg = createAndAddElement("img", null, null, fgDiv);
          if (createImage(fgImg, fg.src, `showPage:${sceneId}_fg_${fgindex}`)) {
            setImportantStyle(fgImg, "width", "100%");
            setImportantStyle(fgImg, "height", "100%");
            setImportantStyle(fgImg, "objectFit", "contain");
          }
        } else if (fg.description) {
          fgDiv.textContent = fg.description;
        }
      });

      s.characters?.forEach((c, cindex) => {
        const charIndex = (c.style?.zIndex ?? cindex * this.sceneCharacterZIndex) + sceneZIndex;
        const div = createAndAddElement(
          "div",
          `${sceneId}_character_${cindex}`,
          c.style,
          scene,
        );
        if (c.src) {
          const charImg = createAndAddElement("img", null, null, div);
          if (createImage(charImg, c.src, `showPage:${sceneId}_character_${cindex}`)) {
            setImportantStyle(charImg, "width", "100%");
            setImportantStyle(charImg, "height", "100%");
          }
        } else {
          div.textContent = c.name;
        }
        setImportantStyle(div, "zIndex", `${charIndex}`);
        if (c.emotion) div.dataset.emotion = c.emotion;
        if (c.costume) div.dataset.costume = c.costume;
        if (c.characterId) div.dataset.characterId = c.characterId;
      });

      s.captions?.forEach((c, cindex) => {
        const captionIndex = (c.style?.zIndex ?? cindex * this.sceneTextZIndex) + sceneZIndex;
        const div = createAndAddElement(
          "div",
          `${sceneId}_caption_${cindex}`,
          c.style,
          scene,
        );
        setImportantStyle(div, "zIndex", `${captionIndex}`);
        div.textContent = c.text;
      });

      s.dialogues?.forEach((d, dindex) => {
        const dialogueIndex = (d.style?.zIndex ?? dindex * this.sceneTextZIndex) + sceneZIndex;
        const div = createAndAddElement(
          "div",
          `${sceneId}_dialogue_${dindex}`,
          d.style,
          scene,
        );
        setImportantStyle(div, "zIndex", `${dialogueIndex}`);
        div.textContent = d.text;
        if (d.mode) div.classList.add(d.mode);
        if (d.emotions) div.dataset.emotions = JSON.stringify(d.emotions);
        if (d.framing) div.dataset.framing = JSON.stringify(d.framing);
        if (d.poseHints) div.dataset.poseHints = JSON.stringify(d.poseHints);
        if (d.characterId) div.dataset.characterId = d.characterId;
      });

      s.visualEffects?.forEach((vfx, vfxindex) => {
        const vfxZIndex = (vfx.style?.zIndex ?? 500) + sceneZIndex;
        const div = createAndAddElement(
          "div",
          `${sceneId}_vfx_${vfxindex}`,
          null,
          scene,
        );
        setImportantStyle(div, "position", "absolute");
        setImportantStyle(div, "inset", "0");
        setImportantStyle(div, "zIndex", `${vfxZIndex}`);
        setImportantStyle(div, "pointerEvents", "none");

        if (vfx.type === "gradient" && vfx.config?.stops) {
          const stops = vfx.config.stops.map(([color, pct]) => `${color} ${pct * 100}%`).join(", ");
          const dir = vfx.config.direction ?? "to bottom";
          setImportantStyle(div, "background", `linear-gradient(${dir}, ${stops})`);
        } else if (vfx.type === "atmosphere") {
          const color = vfx.config?.color ?? "rgba(0,0,0,0.3)";
          setImportantStyle(div, "background", color);
          if (vfx.intensity != null) {
            setImportantStyle(div, "opacity", String(vfx.intensity));
          }
        } else if (vfx.type === "blur") {
          setImportantStyle(div, "backdropFilter", `blur(${vfx.config?.radius ?? 5}px)`);
        } else if (vfx.type === "vignette") {
          const color = vfx.config?.color ?? "rgba(0,0,0,0.6)";
          const radius = vfx.config?.radius ?? "70%";
          setImportantStyle(div, "background", `radial-gradient(ellipse at center, transparent ${radius}, ${color} 100%)`);
        }

        if (vfx.style) {
          for (const [key, val] of Object.entries(vfx.style)) {
            if (key !== "zIndex" && val != null) setImportantStyle(div, key, String(val));
          }
        }
      });
    });

    return layoutDiv;
  }
}

export class ComicsProject {
  static init({
    id,
    name,
    description,
    contextualInfo,
    characters,
    history,
    onCreate,
    onUpdate,
    onDelete,
    onNumberCreate,
    onNumberUpdate,
    onNumberDelete,
    onPageCreate,
    onPageUpdate,
    onPageDelete,
    renderer = new ComicsHTMLRenderer(),
  }) {
    const base = onCreate?.(id, name, description, contextualInfo, characters, history) ?? {};
    Object.setPrototypeOf(base, ComicsProject.prototype);

    base.renderer = renderer;
    base.numbers = Array.isArray(base.numbers) ? base.numbers : [];
    base.pages = Array.isArray(base.pages) ? base.pages : [];
    base.onNumberCreate = onNumberCreate;
    base.onNumberUpdate = onNumberUpdate;
    base.onNumberDelete = onNumberDelete;
    base.onPageCreate = onPageCreate;
    base.onPageUpdate = onPageUpdate;
    base.onPageDelete = onPageDelete;

    base.update = (...args) => onUpdate?.(...args);
    base.delete = (...args) => onDelete?.(...args);

    return base;
  }

  createNumber(number, logo, title, cover, style, root, pages, description, contextualInfo, characters, history) {
    this.numbers = Array.isArray(this.numbers) ? this.numbers : [];
    if (this.numbers[number - 1]) return this.numbers[number - 1];

    const numberModel =
      this.onNumberCreate?.(this, number, logo, title, cover, style, root, pages, description, contextualInfo, characters, history) ?? {
        number,
        logo,
        title,
        cover,
        style,
        pages,
        description,
        contextualInfo,
        characters,
        history,
      };

    numberModel.render = () =>
      this.renderer.showNumber(
        numberModel.number,
        numberModel.logo,
        numberModel.title,
        numberModel.cover,
        numberModel.style,
        root,
        pages,
      );

    this.numbers[number - 1] = numberModel;
    return numberModel;
  }

  updateNumber(number, logo, title, cover, style, root, pages, description, contextualInfo, characters, history) {
    this.numbers = Array.isArray(this.numbers) ? this.numbers : [];
    const existing = this.numbers[number - 1];

    const numberModel =
      this.onNumberUpdate?.(this, number, logo, title, cover, style, root, pages, description, contextualInfo, characters, history) ?? {
        ...(existing ?? {}),
        number,
        logo,
        title,
        cover,
        style,
        pages,
        description,
        contextualInfo,
        characters,
        history,
      };

    numberModel.render = () =>
      this.renderer.showNumber(
        numberModel.number,
        numberModel.logo,
        numberModel.title,
        numberModel.cover,
        numberModel.style,
        root,
        pages,
      );

    this.numbers[number - 1] = numberModel;
    return numberModel;
  }

  deleteNumber(number) {
    const numberModel = this.onNumberDelete?.(this, number);
    this.numbers = Array.isArray(this.numbers) ? this.numbers : [];
    this.numbers = this.numbers.filter((_, n) => n !== number - 1);
    return numberModel;
  }

  createPage(pageNumber, logo, title, cover, style, root, pages, page) {
    this.pages = Array.isArray(this.pages) ? this.pages : [];
    if (this.pages[pageNumber - 1]) return this.pages[pageNumber - 1];

    const pageModel =
      this.onPageCreate?.(this, pageNumber, logo, title, cover, style, root, pages, page) ?? {
        pageNumber,
        logo,
        title,
        cover,
        style,
        page,
      };

    pageModel.render = () => this.renderer.showPage(pageModel.page, pageNumber, root);
    this.pages[pageNumber - 1] = pageModel;
    return pageModel;
  }

  updatePage(pageNumber, logo, title, cover, style, root, pages, page) {
    this.pages = Array.isArray(this.pages) ? this.pages : [];
    const existing = this.pages[pageNumber - 1];

    const pageModel =
      this.onPageUpdate?.(this, pageNumber, logo, title, cover, style, root, pages, page) ?? {
        ...(existing ?? {}),
        pageNumber,
        logo,
        title,
        cover,
        style,
        page,
      };

    pageModel.render = () => this.renderer.showPage(pageModel.page, pageNumber, root);
    this.pages[pageNumber - 1] = pageModel;
    return pageModel;
  }

  deletePage(pageNumber) {
    const pageModel = this.onPageDelete?.(this, pageNumber);
    this.pages = Array.isArray(this.pages) ? this.pages : [];
    this.pages = this.pages.filter((_, p) => p !== pageNumber - 1);
    return pageModel;
  }
}

export class Comics {
  static renderer = new ComicsHTMLRenderer();

  static showNumber(number, logo, title, cover, style, root, pages) {
    return Comics.renderer.showNumber(number, logo, title, cover, style, root, pages);
  }

  static showPage(page, pgNumber, root) {
    return Comics.renderer.showPage(page, pgNumber, root);
  }

  static initComicsContainer(options) {
    return ComicsProject.init({ ...options, renderer: options?.renderer ?? Comics.renderer });
  }
}
