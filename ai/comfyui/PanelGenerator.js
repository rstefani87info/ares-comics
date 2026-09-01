import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

export class PanelGenerator {
  constructor({
    imageProvider,
    workflowBuilder,
    panelPromptBuilder,
    scenePromptBuilder,
    characterRefManager,
    cache,
    queue,
    promptSerializer,
    config = {},
  } = {}) {
    this.imageProvider = imageProvider;
    this.workflowBuilder = workflowBuilder;
    this.promptBuilder = panelPromptBuilder;
    this.scenePromptBuilder = scenePromptBuilder;
    this.characterRefManager = characterRefManager;
    this.cache = cache;
    this.queue = queue;
    this.promptSerializer = promptSerializer;
    this.config = config;
  }

  async generatePanel(panel, { dryRun = false } = {}) {
    const { outputDir = "generated", workflow = "panel-basic", seedMode = "derived" } = this.config;

    const characterDataMap = {};
    if (this.characterRefManager) {
      for (const char of panel.characters ?? []) {
        const charId = char.characterId ?? char.id;
        try {
          characterDataMap[charId] = await this.characterRefManager.loadCharacter(charId);
        } catch {}
      }
    }

    const { positive, negative } = this.promptBuilder
      ? await this.promptBuilder.build(panel, characterDataMap)
      : { positive: panel.scene?.description ?? "", negative: "" };

    if (this.promptSerializer && !dryRun) {
      await this.promptSerializer.serialize(this.config.projectRoot, panel.id, {
        prompt: positive,
        negativePrompt: negative,
        panel,
      });
    }

    const seed = this._resolveSeed(panel, seedMode);

    if (!dryRun && this.cache) {
      const cached = await this.cache.get(panel, characterDataMap, this.config.style, workflow, this.config);
      if (cached) {
        return { ...cached.result, fromCache: true };
      }
    }

    const genTask = async () => {
      if (dryRun) {
        return {
          success: true,
          dryRun: true,
          panelId: panel.id,
          prompt: positive,
          negativePrompt: negative,
          seed,
          workflow,
          width: this.config.generation?.width ?? 1024,
          height: this.config.generation?.height ?? 1024,
          characters: (panel.characters ?? []).map((c) => c.characterId ?? c.id),
          characterData: characterDataMap,
        };
      }

      const result = await this.imageProvider.generatePanel({
        id: panel.id,
        scene: panel.scene,
        characters: panel.characters,
        style: this.config.style ?? "comic-default",
        prompt: positive,
        negativePrompt: negative,
        seed,
      });

      if (this.cache) {
        await this.cache.set(panel, characterDataMap, this.config.style, workflow, this.config, result);
      }

      return result;
    };

    if (this.queue && !dryRun) {
      return this.queue.enqueue(genTask, { id: panel.id });
    }

    return genTask();
  }

  async generateSceneLayers(scene, { dryRun = false } = {}) {
    if (!this.scenePromptBuilder) {
      throw new Error("ScenePromptBuilder required for layer generation");
    }

    const results = {
      background: null,
      foreground: [],
      characters: [],
    };

    if (scene.background) {
      const bgPrompt = this.scenePromptBuilder.buildBackgroundPrompt(scene, {
        direction: scene.background.direction,
        zoom: scene.background.zoom,
      });

      results.background = await this._generateLayer({
        id: `${scene.id}-background`,
        prompt: bgPrompt,
        scene,
        dryRun,
      });
    }

    for (const fg of scene.foreground ?? []) {
      const fgPrompt = this.scenePromptBuilder.buildForegroundPrompt(fg, { scene });
      const fgResult = await this._generateLayer({
        id: `${scene.id}-fg-${fg.id}`,
        prompt: fgPrompt,
        scene,
        dryRun,
      });
      results.foreground.push({ id: fg.id, ...fgResult });
    }

    for (const char of scene.characters ?? []) {
      const charId = char.characterId ?? char.id;
      let charData = null;
      if (this.characterRefManager) {
        try { charData = await this.characterRefManager.loadCharacter(charId); } catch {}
      }

      const charPrompt = this.scenePromptBuilder.buildCharacterPrompt(char, charData, { scene });
      const charResult = await this._generateLayer({
        id: `${scene.id}-char-${charId}`,
        prompt: charPrompt,
        scene,
        dryRun,
      });
      results.characters.push({ id: charId, ...charResult });
    }

    return results;
  }

  async _generateLayer({ id, prompt, scene, dryRun }) {
    if (dryRun) {
      return { dryRun: true, id, prompt };
    }

    return this.imageProvider.generatePanel({
      id,
      scene: { description: prompt },
      style: "comic-default",
      prompt,
    });
  }

  _resolveSeed(panel, mode) {
    if (mode === "fixed" && panel.seed) return panel.seed;
    if (mode === "random") return Math.floor(Math.random() * 2147483647);

    const hash = crypto.createHash("md5");
    hash.update(JSON.stringify({
      projectId: this.config.projectId,
      panelId: panel.id,
      characters: (panel.characters ?? []).map((c) => c.characterId ?? c.id),
    }));
    return parseInt(hash.digest("hex").slice(0, 8), 16);
  }

  async generateCharacterSheet(characterId, sheetType, options = {}) {
    if (this.imageProvider?.generateCharacterSheet) {
      return this.imageProvider.generateCharacterSheet(characterId, sheetType, options);
    }
    throw new Error("Image provider does not support character sheet generation");
  }
}

export default PanelGenerator;
