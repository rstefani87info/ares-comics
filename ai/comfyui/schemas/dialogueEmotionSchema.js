const FRAMING_TYPES = [
  "primo-piano-facciale",
  "primo-piano-sguardo",
  "primo-piano-bocca",
  "primo-piano",
  "mezzo-piano",
  "piano-figura-intero",
  "piano-figura-mezzo",
  "piano-figura-totale",
  "contro-piano",
  "profilo",
  "dorsale",
  "di-spalle",
  "dall-alto",
  "dal-basso",
];

const ARTICULATIONS = [
  "collo",
  "spalla-sx", "spalla-dx",
  "gomito-sx", "gomito-dx",
  "polso-sx", "polso-dx",
  "anca-sx", "anca-dx",
  "ginocchio-sx", "ginocchio-dx",
  "caviglia-sx", "caviglia-dx",
  "occhio-sx", "occhio-dx",
  "bocca",
  "mento",
];

const AXIS = ["x", "y", "z"];

function validateEmotionTag(tag) {
  const errors = [];
  if (!Array.isArray(tag) || tag.length < 1 || tag.length > 2) {
    errors.push("emotion tag must be [name] or [name, percentage]");
    return { valid: false, errors };
  }
  if (typeof tag[0] !== "string" || tag[0].length === 0) {
    errors.push("emotion name must be a non-empty string");
  }
  if (tag.length === 2 && tag[1] != null) {
    const pct = typeof tag[1] === "string" ? parseFloat(tag[1]) : tag[1];
    if (typeof pct !== "number" || isNaN(pct) || pct < 0 || pct > 100) {
      errors.push("emotion percentage must be a number 0-100");
    }
  }
  return { valid: errors.length === 0, errors };
}

function validateArticulation(art) {
  const errors = [];
  if (!art || typeof art !== "object") {
    errors.push("articulation must be an object");
    return { valid: false, errors };
  }
  if (!art.joint || !ARTICULATIONS.includes(art.joint)) {
    errors.push(`articulation.joint must be one of: ${ARTICULATIONS.join(", ")}`);
  }
  if (art.rotation) {
    for (const axis of AXIS) {
      if (art.rotation[axis] != null) {
        const val = art.rotation[axis];
        if (typeof val !== "number" || val < -180 || val > 180) {
          errors.push(`articulation.rotation.${axis} must be a number -180..180`);
        }
      }
    }
  }
  return { valid: errors.length === 0, errors };
}

export const DialogueEmotionSchema = {
  FRAMING_TYPES,
  ARTICULATIONS,
  AXIS,

  validateEmotions(emotions) {
    const errors = [];
    if (!Array.isArray(emotions)) {
      return { valid: false, errors: ["emotions must be an array of [name, percentage?] tuples"] };
    }
    for (let i = 0; i < emotions.length; i++) {
      const result = validateEmotionTag(emotions[i]);
      if (!result.valid) errors.push(`emotions[${i}]: ${result.errors.join("; ")}`);
    }
    const totalPct = emotions.reduce((sum, e) => {
      const pct = e.length === 2 && e[1] != null
        ? (typeof e[1] === "string" ? parseFloat(e[1]) : e[1])
        : 0;
      return sum + pct;
    }, 0);
    if (totalPct > 100) {
      errors.push("total emotion percentages exceed 100%");
    }
    return { valid: errors.length === 0, errors };
  },

  validateFraming(framing) {
    const errors = [];
    if (!framing || typeof framing !== "object") {
      return { valid: false, errors: ["framing must be an object"] };
    }
    if (framing.type && !FRAMING_TYPES.includes(framing.type)) {
      errors.push(`framing.type must be one of: ${FRAMING_TYPES.join(", ")}`);
    }
    if (framing.distance != null && (typeof framing.distance !== "number" || framing.distance < 0)) {
      errors.push("framing.distance must be a non-negative number");
    }
    return { valid: errors.length === 0, errors };
  },

  validatePoseHints(poseHints) {
    const errors = [];
    if (!poseHints || typeof poseHints !== "object") {
      return { valid: false, errors: ["poseHints must be an object"] };
    }
    if (poseHints.articulations && Array.isArray(poseHints.articulations)) {
      for (let i = 0; i < poseHints.articulations.length; i++) {
        const result = validateArticulation(poseHints.articulations[i]);
        if (!result.valid) errors.push(`articulations[${i}]: ${result.errors.join("; ")}`);
      }
    }
    if (poseHints.weightShift != null && (typeof poseHints.weightShift !== "number" || poseHints.weightShift < -1 || poseHints.weightShift > 1)) {
      errors.push("poseHints.weightShift must be a number -1..1");
    }
    if (poseHints.lean != null && (typeof poseHints.lean !== "number" || poseHints.lean < -45 || poseHints.lean > 45)) {
      errors.push("poseHints.lean must be a number -45..45 degrees");
    }
    return { valid: errors.length === 0, errors };
  },

  validateDialogue(dialogue) {
    const errors = [];
    if (!dialogue || typeof dialogue !== "object") {
      return { valid: false, errors: ["dialogue must be an object"] };
    }
    if (dialogue.text && typeof dialogue.text !== "string") {
      errors.push("dialogue.text must be a string");
    }
    if (dialogue.emotions) {
      const emotionsResult = DialogueEmotionSchema.validateEmotions(dialogue.emotions);
      if (!emotionsResult.valid) errors.push(`emotions: ${emotionsResult.errors.join("; ")}`);
    }
    if (dialogue.framing) {
      const framingResult = DialogueEmotionSchema.validateFraming(dialogue.framing);
      if (!framingResult.valid) errors.push(`framing: ${framingResult.errors.join("; ")}`);
    }
    if (dialogue.poseHints) {
      const poseResult = DialogueEmotionSchema.validatePoseHints(dialogue.poseHints);
      if (!poseResult.valid) errors.push(`poseHints: ${poseResult.errors.join("; ")}`);
    }
    return { valid: errors.length === 0, errors };
  },

  createEmotion(name, percentage = null) {
    return percentage != null ? [name, percentage] : [name];
  },

  createEmotions(emotionPairs) {
    return emotionPairs.map(([name, pct]) => DialogueEmotionSchema.createEmotion(name, pct));
  },

  emotionsToPrompt(emotions) {
    if (!Array.isArray(emotions) || emotions.length === 0) return "neutrale";
    return emotions
      .map(([name, pct]) => pct != null ? `${name} ${pct}%` : name)
      .join(", ");
  },

  createFraming({ type, angle, distance, description } = {}) {
    return { type, angle, distance, description };
  },

  createArticulation({ joint, rotation = {}, description } = {}) {
    return { joint, rotation, description };
  },

  createPoseHints({ articulations = [], weightShift, lean, description } = {}) {
    return { articulations, weightShift, lean, description };
  },
};

export default DialogueEmotionSchema;
