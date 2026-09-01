const SHOT_TYPES = ["extreme-close-up", "close-up", "medium-close-up", "medium", "medium-long", "long", "extreme-long"];
const ANGLE_TYPES = ["eye-level", "low", "high", "dutch", "bird-eye", "worm-eye", "overhead"];
const ZOOM_TYPES = ["wide", "normal", "telephoto", "macro"];

function validateStyle(style) {
  const errors = [];
  if (style != null && typeof style !== "object") {
    errors.push("style must be an object");
    return { valid: false, errors };
  }
  if (style) {
    const allowedKeys = [
      "position", "top", "left", "right", "bottom", "zIndex",
      "width", "height", "opacity", "transform", "background",
      "filter", "pointerEvents", "inset", "objectFit",
    ];
    for (const key of Object.keys(style)) {
      if (!allowedKeys.includes(key)) {
        errors.push(`style.${key} is not an allowed CSS property`);
      }
    }
  }
  return { valid: errors.length === 0, errors };
}

export const SceneSpecSchema = {
  SHOT_TYPES,
  ANGLE_TYPES,
  ZOOM_TYPES,

  validateCamera(camera) {
    const errors = [];
    if (!camera || typeof camera !== "object") {
      return { valid: false, errors: ["camera is required"] };
    }
    if (camera.shot && !SHOT_TYPES.includes(camera.shot)) {
      errors.push(`camera.shot must be one of: ${SHOT_TYPES.join(", ")}`);
    }
    if (camera.angle && !ANGLE_TYPES.includes(camera.angle)) {
      errors.push(`camera.angle must be one of: ${ANGLE_TYPES.join(", ")}`);
    }
    if (camera.zoom && !ZOOM_TYPES.includes(camera.zoom)) {
      errors.push(`camera.zoom must be one of: ${ZOOM_TYPES.join(", ")}`);
    }
    return { valid: errors.length === 0, errors };
  },

  validateBackground(bg) {
    const errors = [];
    if (!bg || typeof bg !== "object") {
      return { valid: false, errors: ["background must be an object"] };
    }
    if (bg.type && !["image", "solid", "gradient", "generated"].includes(bg.type)) {
      errors.push("background.type must be one of: image, solid, gradient, generated");
    }
    if (bg.type === "image" && (!bg.src || typeof bg.src !== "string")) {
      errors.push("background.src is required when type is 'image'");
    }
    if (bg.type === "solid" && !bg.color) {
      errors.push("background.color is required when type is 'solid'");
    }
    if (bg.direction && typeof bg.direction !== "string") {
      errors.push("background.direction must be a string (cardinal direction)");
    }
    if (bg.zoom && typeof bg.zoom !== "string") {
      errors.push("background.zoom must be a string");
    }
    const styleResult = validateStyle(bg.style);
    if (!styleResult.valid) errors.push(...styleResult.errors);
    return { valid: errors.length === 0, errors };
  },

  validateForeground(obj) {
    const errors = [];
    if (!obj || typeof obj !== "object") {
      return { valid: false, errors: ["foreground object must be an object"] };
    }
    if (!obj.id || typeof obj.id !== "string") {
      errors.push("foreground.id is required");
    }
    if (!obj.type || !["image", "vegetation", "crowd", "prop", "effect"].includes(obj.type)) {
      errors.push("foreground.type must be one of: image, vegetation, crowd, prop, effect");
    }
    if (obj.placement && !["behind", "front", "overlay"].includes(obj.placement)) {
      errors.push("foreground.placement must be one of: behind, front, overlay");
    }
    const styleResult = validateStyle(obj.style);
    if (!styleResult.valid) errors.push(...styleResult.errors);
    return { valid: errors.length === 0, errors };
  },

  validateCharacterInScene(char) {
    const errors = [];
    if (!char || typeof char !== "object") {
      return { valid: false, errors: ["character must be an object"] };
    }
    if (!char.characterId || typeof char.characterId !== "string") {
      errors.push("character.characterId is required");
    }
    if (!char.emotion || typeof char.emotion !== "string") {
      errors.push("character.emotion is required");
    }
    if (char.costume && typeof char.costume !== "string") {
      errors.push("character.costume must be a string (costume id)");
    }
    if (char.pose && typeof char.pose !== "string") {
      errors.push("character.pose must be a string (pose name)");
    }
    if (char.contextualSigns && Array.isArray(char.contextualSigns)) {
      const validSigns = ["scar", "wound", "tear", "sweat", "dirt", "blood", "rain", "dust"];
      for (const sign of char.contextualSigns) {
        const signType = typeof sign === "string" ? sign : sign.type;
        if (!validSigns.includes(signType)) {
          errors.push(`contextualSigns.type must be one of: ${validSigns.join(", ")}`);
        }
      }
    }
    const styleResult = validateStyle(char.style);
    if (!styleResult.valid) errors.push(...styleResult.errors);
    return { valid: errors.length === 0, errors };
  },

  validateVisualEffect(vfx) {
    const errors = [];
    if (!vfx || typeof vfx !== "object") {
      return { valid: false, errors: ["visualEffect must be an object"] };
    }
    if (!vfx.type || !["gradient", "atmosphere", "vignette", "blur"].includes(vfx.type)) {
      errors.push("visualEffect.type must be one of: gradient, atmosphere, vignette, blur");
    }
    if (vfx.intensity != null && (typeof vfx.intensity !== "number" || vfx.intensity < 0 || vfx.intensity > 1)) {
      errors.push("visualEffect.intensity must be a number 0-1");
    }
    const styleResult = validateStyle(vfx.style);
    if (!styleResult.valid) errors.push(...styleResult.errors);
    return { valid: errors.length === 0, errors };
  },

  validateScene(scene) {
    const errors = [];
    if (!scene || typeof scene !== "object") {
      return { valid: false, errors: ["scene must be an object"] };
    }
    if (scene.id && typeof scene.id !== "string") {
      errors.push("scene.id must be a string");
    }
    if (scene.camera) {
      const cameraResult = SceneSpecSchema.validateCamera(scene.camera);
      if (!cameraResult.valid) errors.push(`camera: ${cameraResult.errors.join("; ")}`);
    }
    if (scene.background) {
      const bgResult = SceneSpecSchema.validateBackground(scene.background);
      if (!bgResult.valid) errors.push(`background: ${bgResult.errors.join("; ")}`);
    }
    if (scene.foreground && Array.isArray(scene.foreground)) {
      for (let i = 0; i < scene.foreground.length; i++) {
        const fgResult = SceneSpecSchema.validateForeground(scene.foreground[i]);
        if (!fgResult.valid) errors.push(`foreground[${i}]: ${fgResult.errors.join("; ")}`);
      }
    }
    if (scene.characters && Array.isArray(scene.characters)) {
      for (let i = 0; i < scene.characters.length; i++) {
        const charResult = SceneSpecSchema.validateCharacterInScene(scene.characters[i]);
        if (!charResult.valid) errors.push(`characters[${i}]: ${charResult.errors.join("; ")}`);
      }
    }
    if (scene.visualEffects && Array.isArray(scene.visualEffects)) {
      for (let i = 0; i < scene.visualEffects.length; i++) {
        const vfxResult = SceneSpecSchema.validateVisualEffect(scene.visualEffects[i]);
        if (!vfxResult.valid) errors.push(`visualEffects[${i}]: ${vfxResult.errors.join("; ")}`);
      }
    }
    return { valid: errors.length === 0, errors };
  },

  createBackground({ type = "image", src, color, direction, zoom, style = {} } = {}) {
    return { type, src, color, direction, zoom, style };
  },

  createForeground({ id, type = "image", src, description, placement = "front", zIndex = 50, style = {} } = {}) {
    return { id, type, src, description, placement, zIndex, style };
  },

  createCharacterInScene({ characterId, emotion, costume, pose, action, contextualSigns = [], style = {} } = {}) {
    return { characterId, emotion, costume, pose, action, contextualSigns, style };
  },

  createVisualEffect({ type, config = {}, blueprint, intensity = 0.5, style = {} } = {}) {
    return { type, config, blueprint, intensity, style };
  },

  createScene({ id, camera = {}, background, foreground = [], characters = [], visualEffects = [], captions = [], dialogues = [], style = {} } = {}) {
    return { id, camera, background, foreground, characters, visualEffects, captions, dialogues, style };
  },
};

export default SceneSpecSchema;
