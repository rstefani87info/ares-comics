import {
  AgentProfile,
  AgentSession,
  ProviderRouter,
  PromptAssembler,
} from "@ares/ai-3rd-party";

function buildCharacterContext(character) {
  if (!character) return "";
  const parts = [];
  if (character.name) parts.push(`Nome: ${character.name}`);
  if (character.physical?.description)
    parts.push(`Descrizione fisica: ${character.physical.description}`);
  if (character.voice?.tone) parts.push(`Tono di voce: ${character.voice.tone}`);
  if (character.voice?.catchphrase)
    parts.push(`Frase ricorrente: ${character.voice.catchphrase}`);
  if (character.personality?.traits?.length)
    parts.push(`Tratti: ${character.personality.traits.join(", ")}`);
  return parts.join("; ");
}

function buildSceneContext(scene) {
  if (!scene) return "";
  const parts = [];
  if (scene.location) parts.push(`Luogo: ${scene.location}`);
  if (scene.time) parts.push(`Momento: ${scene.time}`);
  if (scene.lighting) parts.push(`Illuminazione: ${scene.lighting}`);
  if (scene.description) parts.push(`Contesto: ${scene.description}`);
  return parts.join("; ");
}

function emotionsToPrompt(emotions) {
  if (!Array.isArray(emotions) || emotions.length === 0) return "neutrale";
  return emotions
    .map(([name, pct]) => `${name} ${pct ?? ""}`.trim())
    .join(", ");
}

export class DialogueGenerator {
  constructor({ providerRouter, profile, defaultVariants = 3 } = {}) {
    this.router =
      providerRouter ??
      new ProviderRouter({ providersById: this._buildDefaultProviders() });
    this.profile =
      profile ??
      new AgentProfile({
        id: "comics-dialogue-writer",
        name: "Comics Dialogue Writer",
        role: "Scrittore di dialoghi per fumetti",
        preferredProviders: ["cli-opencode", "cli-aider", "cli-goose", "api-openai"],
      });
    this.defaultVariants = defaultVariants;
  }

  _buildDefaultProviders() {
    return {};
  }

  _assemblePrompt({
    mode = "dialogue",
    context,
    character,
    scene,
    existingText,
    emotions,
    instruction,
  }) {
    const assembler = new PromptAssembler();
    assembler.addSection("RUOLO", [
      "Sei un autore di dialoghi per fumetti professionista.",
      "Produci testi naturali, in italiano, aderenti al personaggio e al contesto.",
      "Rispondi ESCLUSIVAMENTE con un array JSON di massimo 3 alternative, senza commenti.",
      "Formato risposta: [{\"text\": \"...\"}, {\"text\": \"...\"}, {\"text\": \"...\"}]",
    ]);

    if (context?.project?.contextualInfo) {
      assembler.addSection("CONTESTO STORIA", [context.project.contextualInfo]);
    }

    const charCtx = buildCharacterContext(character);
    if (charCtx) assembler.addSection("PERSONAGGIO", [charCtx]);

    const sceneCtx = buildSceneContext(scene);
    if (sceneCtx) assembler.addSection("SCENA", [sceneCtx]);

    if (emotions) {
      assembler.addSection("EMOTIVITA'", [
        `Grado emotivo del parlante: ${emotionsToPrompt(emotions)}`,
      ]);
    }

    if (mode === "dialogue") {
      assembler.addSection("ATTIVITA'", [
        "Genera battute di dialogo realistiche, tenendo conto della lunghezza tipica di un balloon da fumetto (max 3-4 frasi corte).",
      ]);
    } else if (mode === "caption") {
      assembler.addSection("ATTIVITA'", [
        "Genera didascalie narrative per fumetti: brevi, evocative, compatibili con una casella caption.",
      ]);
    } else if (mode === "rewrite") {
      assembler.addSection("ATTIVITA'", [
        `Riscrivi il testo seguente mantenendone il significato, ma con stile e inflessioni diversi: "${existingText ?? ""}"`,
      ]);
    }

    if (instruction) {
      assembler.addSection("ISTRUZIONE REDATTORE", [instruction]);
    }

    assembler.addSection("OUTPUT", [
      `Restituisci ESATTAMENTE un array JSON con ${this.defaultVariants} alternative. Nessun testo extra.`,
    ]);

    return assembler.assemble();
  }

  _parseVariants(raw) {
    if (!raw) return [];
    const trimmed = String(raw).trim();
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed
          .map((item) => (typeof item === "string" ? { text: item } : item))
          .filter((v) => v && typeof v.text === "string" && v.text.length > 0);
      }
    } catch (_) {
      const lines = trimmed
        .split(/\n+/)
        .map((l) => l.replace(/^\s*[-*\d.)]+\s*/, "").trim())
        .filter((l) => l.length > 0);
      if (lines.length > 0) return lines.map((text) => ({ text }));
    }
    return [];
  }

  async _callProvider({ prompt, sessionTask }) {
    const provider = this.router.chooseProvider({
      profile: this.profile,
      requiredCapabilities: ["text.generate"],
    });

    const session = new AgentSession({
      id: `comics-dialogue-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      profile: this.profile,
      providerId: provider.id,
      task: sessionTask,
    });

    session.start();
    try {
      const result = await provider.execute({ session, prompt });
      session.complete(result);
      return this._parseVariants(result?.content ?? result ?? "");
    } catch (err) {
      session.fail(err);
      throw err;
    }
  }

  async generateDialogueVariants({
    character,
    scene,
    context,
    emotions,
    instruction,
    variants,
  } = {}) {
    if (variants != null) this.defaultVariants = variants;
    const prompt = this._assemblePrompt({
      mode: "dialogue",
      character,
      scene,
      context,
      emotions,
      instruction,
    });
    return this._callProvider({
      prompt,
      sessionTask: `generate-dialogue:${character?.id ?? "anon"}`,
    });
  }

  async generateCaptionVariants({
    scene,
    context,
    instruction,
    variants,
  } = {}) {
    if (variants != null) this.defaultVariants = variants;
    const prompt = this._assemblePrompt({
      mode: "caption",
      scene,
      context,
      instruction,
    });
    return this._callProvider({
      prompt,
      sessionTask: `generate-caption:${scene?.id ?? "anon"}`,
    });
  }

  async rewriteDialogue({
    character,
    scene,
    context,
    existingText,
    emotions,
    instruction,
    variants,
  } = {}) {
    if (variants != null) this.defaultVariants = variants;
    const prompt = this._assemblePrompt({
      mode: "rewrite",
      character,
      scene,
      context,
      existingText,
      emotions,
      instruction,
    });
    return this._callProvider({
      prompt,
      sessionTask: `rewrite-dialogue:${character?.id ?? "anon"}`,
    });
  }
}

export default DialogueGenerator;
