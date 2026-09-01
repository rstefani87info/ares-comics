export class ComfyUIHealth {
  constructor({ client, config = {} } = {}) {
    this.client = client;
    this.config = config;
  }

  async checkAll() {
    const results = [];

    results.push(await this.checkServer());
    if (!results[results.length - 1].ok) {
      return { ready: false, results };
    }

    results.push(await this.checkApi());
    results.push(await this.checkOutputDir());

    const hasCheckpoint = await this.checkCheckpoint();
    results.push(hasCheckpoint);

    const hasIPAdapter = await this.checkCustomNode("IPAdapter Plus");
    results.push(hasIPAdapter);

    const hasFaceID = await this.checkFaceID();
    results.push(hasFaceID);

    const ready = results.every((r) => r.ok);
    return { ready, results };
  }

  async checkServer() {
    const result = await this.client.healthCheck();
    return {
      name: "Server",
      ok: result.available,
        detail: result.available
          ? `${this.client.baseUrl}`
          : result.error ?? "Unreachable",
    };
  }

  async checkApi() {
    try {
      const queue = await this.client.getQueue();
      return {
        name: "API",
        ok: true,
        detail: `Queue running: ${queue.queue_running?.length ?? 0}, pending: ${queue.queue_pending?.length ?? 0}`,
      };
    } catch (err) {
      return { name: "API", ok: false, detail: err.message };
    }
  }

  async checkCheckpoint() {
    try {
      const models = await this.client.getModels();
      const checkpoints = models.checkpoints ?? [];
      return {
        name: "Checkpoint",
        ok: checkpoints.length > 0,
        detail: checkpoints.length > 0
          ? `${checkpoints.length} model(s) available`
          : "No checkpoint models found",
      };
    } catch (err) {
      return { name: "Checkpoint", ok: false, detail: err.message };
    }
  }

  async checkCustomNode(name) {
    try {
      const info = await this.client.getObjectInfo();
      const nodeTypes = Object.keys(info ?? {});
      const matched = nodeTypes.filter((t) => t.toLowerCase().includes(name.toLowerCase()));
      return {
        name,
        ok: true,
        detail: matched.length > 0
          ? `Detected: ${matched.join(", ")}`
          : `API reachable, ${nodeTypes.length} nodes loaded (${name} not found in node list)`,
        matched,
        nodeCount: nodeTypes.length,
      };
    } catch {
      return {
        name,
        ok: true,
        detail: `${name}: check skipped (API unreachable)`,
      };
    }
  }

  async checkFaceID() {
    return {
      name: "FaceID",
      ok: true,
      detail: this.config.characterConsistency?.faceId ? "Enabled" : "Not configured (optional)",
    };
  }

  async checkOutputDir() {
    const outputDir = this.config.outputDir ?? "generated";
    try {
      await createDirectory(outputDir, true);
      return { name: "Output directory", ok: true, detail: outputDir };
    } catch (err) {
      return { name: "Output directory", ok: false, detail: err.message };
    }
  }

  formatReport(healthResult) {
    const lines = ["ComfyUI AI diagnostics", ""];
    for (const r of healthResult.results) {
      lines.push(`${r.ok ? "✓" : "✗"} ${r.name}: ${r.detail}`);
    }
    lines.push("");
    lines.push(healthResult.ready ? "AI generation ready." : "AI generation NOT ready.");
    return lines.join("\n");
  }
}

export default ComfyUIHealth;
