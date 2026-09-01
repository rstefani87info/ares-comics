import { SceneSpecSchema } from "./sceneSpecSchema.js";

export const PanelSpecSchema = {
  validatePanel(panel) {
    const errors = [];
    if (!panel || typeof panel !== "object") {
      return { valid: false, errors: ["panel must be an object"] };
    }
    if (!panel.id || typeof panel.id !== "string") {
      errors.push("panel.id is required");
    }
    if (panel.scene) {
      const sceneResult = SceneSpecSchema.validateScene(panel.scene);
      if (!sceneResult.valid) errors.push(`scene: ${sceneResult.errors.join("; ")}`);
    }
    if (panel.style) {
      const allowedKeys = [
        "position", "top", "left", "right", "bottom", "zIndex",
        "width", "height", "opacity", "transform", "overflow",
      ];
      for (const key of Object.keys(panel.style)) {
        if (!allowedKeys.includes(key)) {
          errors.push(`style.${key} is not an allowed panel CSS property`);
        }
      }
    }
    return { valid: errors.length === 0, errors };
  },

  createPanel({
    id,
    scene = {},
    style = {},
    position = { x: 0, y: 0 },
    dimensions = { width: "100%", height: "100%" },
  } = {}) {
    return { id, scene, style, position, dimensions };
  },

  createLayeredImage({
    id,
    src,
    type = "image",
    position = { x: 0, y: 0 },
    zIndex = 0,
    opacity = 1,
    style = {},
  } = {}) {
    return { id, src, type, position, zIndex, opacity, style };
  },
};

export default PanelSpecSchema;
