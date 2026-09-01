import path from "node:path";
import { fileURLToPath } from "node:url";
import { getFileContent } from "@ares/files";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const DEFAULT_LOCALE = "it";
const SUPPORTED_LOCALES = ["it", "en"];

export class TextDescriber {
  constructor({ locale = DEFAULT_LOCALE, customLocales = {} } = {}) {
    this.locale = locale;
    this._locales = { ...customLocales };
    this._loaded = new Set();
  }

  async loadLocale(locale) {
    if (this._loaded.has(locale)) return;
    if (this._locales[locale]) {
      this._loaded.add(locale);
      return;
    }
    try {
      const filePath = path.join(__dirname, "locales", `${locale}.json`);
      const raw = await getFileContent(filePath, "utf-8");
      this._locales[locale] = JSON.parse(raw);
      this._loaded.add(locale);
    } catch {
      this._locales[locale] = {};
      this._loaded.add(locale);
    }
  }

  _t(locale, section, key, subKey) {
    const loc = this._locales[locale] ?? {};
    const sec = loc[section] ?? {};
    if (subKey) return sec[key]?.[subKey] ?? key;
    return sec[key] ?? key;
  }

  _format(template, values) {
    let result = template;
    for (const [k, v] of Object.entries(values)) {
      result = result.replace(new RegExp(`\\{${k}\\}`, "g"), v ?? "");
    }
    return result;
  }

  async describeScene(scene, { locale } = {}) {
    const loc = locale ?? this.locale;
    await this.loadLocale(loc);
    const parts = [];

    if (scene.location) {
      parts.push(this._format(this._t(loc, "scene", "location"), { value: scene.location }));
    }
    if (scene.time) {
      parts.push(this._format(this._t(loc, "scene", "time"), { value: scene.time }));
    }
    if (scene.lighting) {
      parts.push(this._format(this._t(loc, "scene", "lighting"), { value: scene.lighting }));
    }
    if (scene.mood) {
      parts.push(this._format(this._t(loc, "scene", "mood"), { value: scene.mood }));
    }
    if (scene.description) {
      parts.push(scene.description);
    }

    if (scene.camera) {
      const camParts = this._describeCamera(scene.camera, loc);
      if (camParts) parts.push(camParts);
    }

    if (scene.background) {
      const bgParts = this._describeBackground(scene.background, loc);
      if (bgParts) parts.push(bgParts);
    }

    if (scene.characters?.length) {
      for (const char of scene.characters) {
        const charDesc = await this.describeCharacterInScene(char, { locale: loc });
        if (charDesc) parts.push(charDesc);
      }
    }

    if (scene.foreground?.length) {
      for (const fg of scene.foreground) {
        const fgDesc = this._describeForeground(fg, loc);
        if (fgDesc) parts.push(fgDesc);
      }
    }

    if (scene.visualEffects?.length) {
      for (const vfx of scene.visualEffects) {
        const vfxDesc = this._describeVisualEffect(vfx, loc);
        if (vfxDesc) parts.push(vfxDesc);
      }
    }

    return parts.filter(Boolean).join(". ");
  }

  _describeCamera(camera, loc) {
    const parts = [];
    if (camera.shot) {
      const shotLabel = this._t(loc, "camera", "shot", camera.shot);
      parts.push(shotLabel);
    }
    if (camera.angle) {
      const angleLabel = this._t(loc, "camera", "angle", camera.angle);
      parts.push(angleLabel);
    }
    if (camera.zoom) {
      const zoomLabel = this._t(loc, "camera", "zoom", camera.zoom);
      parts.push(zoomLabel);
    }
    return parts.length > 0 ? `Inquadratura: ${parts.join(", ")}` : "";
  }

  _describeBackground(bg, loc) {
    const parts = [];
    if (bg.type) {
      const typeLabel = this._t(loc, "background", "type", bg.type);
      parts.push(typeLabel);
    }

    if (bg.direction) {
      const dirLabel = this._t(loc, "background", "direction", bg.direction);
      parts.push(dirLabel);
    }

    return parts.join(", ");
  }

  _describeForeground(fg, loc) {
    const parts = [];
    if (fg.type) {
      const typeLabel = this._t(loc, "foreground", "type", fg.type);
      parts.push(typeLabel);
    }

    if (fg.description) parts.push(fg.description);

    if (fg.placement) {
      const placeLabel = this._t(loc, "foreground", "placement", fg.placement);
      parts.push(placeLabel);
    }

    return parts.join(", ");
  }

  _describeVisualEffect(vfx, loc) {
    if (!vfx.type) return "";
    const typeLabel = this._t(loc, "visualEffect", vfx.type);
    if (vfx.intensity != null) {
      return `${typeLabel} (intensità: ${Math.round(vfx.intensity * 100)}%)`;
    }
    return typeLabel;
  }

  async describeCharacterInScene(char, { locale } = {}) {
    const loc = locale ?? this.locale;
    await this.loadLocale(loc);
    const parts = [];

    parts.push(char.characterId ?? char.name ?? "personaggio");

    if (char.emotion) {
      const emotionLabel = this._t(loc, "character", "emotion", char.emotion);
      parts.push(emotionLabel);
    }

    if (char.costume) {
      parts.push(`in costume: ${char.costume}`);
    }

    if (char.pose) {
      const poseLabel = this._t(loc, "character", "pose", char.pose);
      parts.push(poseLabel);
    }

    if (char.action) parts.push(char.action);

    if (char.contextualSigns?.length) {
      for (const sign of char.contextualSigns) {
        const signType = typeof sign === "string" ? sign : sign.type;
        const signLabel = this._t(loc, "character", "contextualSigns", signType);
        parts.push(signLabel);
      }
    }

    if (char.framing) {
      const framingLabel = this._t(loc, "framing", char.framing.type);
      parts.push(`inquadratura: ${framingLabel}`);
    }

    return parts.join(", ");
  }

  async describeDialogue(dialogue, { locale } = {}) {
    const loc = locale ?? this.locale;
    await this.loadLocale(loc);
    const parts = [];

    if (dialogue.characterId) {
      parts.push(`[${dialogue.characterId}]`);
    }

    if (dialogue.text) {
      parts.push(`"${dialogue.text}"`);
    }

    if (dialogue.mode) {
      const modeLabel = this._t(loc, "dialogue", "mode", dialogue.mode);
      parts.push(`(${modeLabel})`);
    }

    if (dialogue.emotions?.length) {
      const emotionDescs = dialogue.emotions.map(([name, pct]) => {
        const label = this._t(loc, "character", "emotion", name);
        return pct != null ? `${label} ${pct}%` : label;
      });
      parts.push(`emozioni: ${emotionDescs.join(", ")}`);
    }

    if (dialogue.framing) {
      const framingLabel = this._t(loc, "framing", dialogue.framing.type);
      parts.push(`inquadratura: ${framingLabel}`);
    }

    if (dialogue.poseHints) {
      const poseParts = [];
      if (dialogue.poseHints.articulations?.length) {
        for (const art of dialogue.poseHints.articulations) {
          const rot = art.rotation ?? {};
          const rotStr = Object.entries(rot)
            .filter(([, v]) => v != null)
            .map(([axis, deg]) => `${axis}:${deg}°`)
            .join(" ");
          poseParts.push(`${art.joint}${rotStr ? ` (${rotStr})` : ""}`);
        }
      }
      if (poseParts.length > 0) {
        parts.push(`posa: ${poseParts.join(", ")}`);
      }
    }

    return parts.join(" ");
  }

  async describeIdentikit(identikit, { locale } = {}) {
    const loc = locale ?? this.locale;
    await this.loadLocale(loc);
    const parts = [];

    if (identikit.body) {
      const buildLabel = this._t(loc, "character", "build", identikit.body.build);
      parts.push(`Corporatura: ${buildLabel}`);
      if (identikit.body.height) parts.push(`Altezza: ${identikit.body.height}cm`);
    }

    if (identikit.costumes?.length) {
      for (const costume of identikit.costumes) {
        parts.push(`Costume "${costume.name}": ${costume.description ?? ""}`);
      }
    }

    if (identikit.expressions?.length) {
      const exprs = identikit.expressions.map((e) => {
        const label = this._t(loc, "character", "emotion", e.emotion);
        return `${label} (${e.intensity ?? 50}%)`;
      });
      parts.push(`Espressioni: ${exprs.join(", ")}`);
    }

    if (identikit.poses?.length) {
      const poses = identikit.poses.map((p) => {
        const label = this._t(loc, "character", "pose", p.name);
        return `${label} - ${p.description}`;
      });
      parts.push(`Pose: ${poses.join("; ")}`);
    }

    return parts.filter(Boolean).join(". ");
  }

  async describePanel(panel, { locale } = {}) {
    const loc = locale ?? this.locale;
    await this.loadLocale(loc);
    const parts = [];

    if (panel.id) parts.push(`Vignetta: ${panel.id}`);

    if (panel.scene) {
      const sceneDesc = await this.describeScene(panel.scene, { locale: loc });
      if (sceneDesc) parts.push(sceneDesc);
    }

    return parts.filter(Boolean).join("\n");
  }

  getSupportedLocales() {
    return [...SUPPORTED_LOCALES];
  }
}

export default TextDescriber;
