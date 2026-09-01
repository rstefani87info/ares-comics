#!/usr/bin/env node
/**
 * @ares/comics — CLI di test per la generazione di una singola immagine.
 *
 * Uso:
 *   comfui-generate-test --prompt "un gatto nello spazio" --image ./ref1.png --image ./ref2.jpg
 *   ares-comfui-generate --prompt "... " --out ./out --style manga
 *   ares-comfui-generate --prompt "... " --dry-run --json --datasource=main
 *
 * Opzioni CLI:
 *   --prompt, -p <text>        (obbligatoria) Testo del prompt positivo
 *   --negative, -n <text>      Prompt negativo (opzionale, default sensato)
 *   --image, -i <url|path>     Immagini di riferimento (ripetibile, una o più)
 *   --out, -o <path>           Directory output (default: ./out)
 *   --style <name>             Stile da styles/*.json (default/manga/noir, default: default)
 *   --width  <px>              Larghezza (default 1024)
 *   --height <px>              Altezza (default 1024)
 *   --steps <N>                Passi KSampler (default 20)
 *   --cfg <N>                  CFG scale (default 7)
 *   --seed <N>                 Seed (default: -1 casuale)
 *   --checkpoint, -m <name>    Checkpoint override (opzionale, altrimenti prende da object_info primo disponibile)
 *   --ip-adapter-weight <0-1>  Peso IPAdapter se ci sono reference (default 0.65)
 *   --server <url>             URL server ComfyUI (default http://127.0.0.1:8188)
 *   --no-server                Non contatta ComfyUI, stampa solo dati e simulazione
 *   --dry-run                  Equivale a --no-server, non scrive files
 *   --force, -f                Sovrascrivi output se esistono
 *   --json, -j                 Output JSON
 *   --datasource[=id]          Annotazione datasource in output JSON
 *   --help, -h                 Aiuto
 *   --version, -v              Versione
 */

import path from "node:path";
import { fileURLToPath } from "node:url";
import { fileExists, createDirectory, getFileContent, setFileContentSync } from "@ares/files";

import { ComfyUIClient, ComfyUIClientError } from "@ares/ai-3rd-party/image-generation/comfyui";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const TOOL_VERSION = "1.0.0";
const TOOL_NAME = "ares-comfui-generate";

const KNOWN_STYLES_DIR = path.resolve(__dirname, "../comfyui/styles");

// ============================================================================
// CLI parsing
// ============================================================================
function printHelp() {
  const help = `
------------------------------------------------------------
 ${TOOL_NAME} v${TOOL_VERSION}
 Test di generazione immagine singola via ComfyUIClient.
------------------------------------------------------------

USO:
  ${TOOL_NAME} -p "un gatto cyberpunk, notturno, neon" [opzioni]
  ${TOOL_NAME} --prompt "..." -i ./rif1.png -i ./rif2.jpg --style manga

OPZIONI:
  --prompt, -p <text>            (obbligatoria) Prompt positivo.
  --negative, -n <text>          Prompt negativo (opzionale).
  --image, -i <path|url>         Immagini di riferimento (ripetibile).
                                   Se è un file locale viene uploadato via uploadImage(),
                                   se è un URL http(s) viene passato come nome file
                                   (assumendo che sia già nella cartella input/ComfyUI).
  --out, -o <dir>                Directory output (default: ./out).
  --style <default|manga|noir>   Preset di stile (default: default).
  --width,  -W <px>              Larghezza (default 1024).
  --height, -H <px>              Altezza (default 1024).
  --steps, -s <N>                Passi KSampler (default 20).
  --cfg, -c <N>                  CFG scale (default 7).
  --seed,  -S <N>                Seed (-1 = casuale, default -1).
  --checkpoint, -m <name>        Nome checkpoint da usare (opzionale, se non
                                 specificato prova il primo disponibile dal
                                 server o un fallback hardcoded).
  --ip-adapter-weight <0-1>      Peso IPAdapter (default 0.65).
  --server <url>                 URL base ComfyUI (default http://127.0.0.1:8188).
  --no-server                    Non contattare il server (dry-run utile per test).
  --dry-run                      Come --no-server + non scrive file su disco.
  --force, -f                    Sovrascrivi output se esistono.
  --json, -j                     Output JSON.
  --datasource[=<id>]            Aggiunge 'datasource' all'output JSON.
  -h, --help                     Questo messaggio.
  -v, --version                  Versione.

ESEMPI:
  # generazione minima, prompt singolo
  ${TOOL_NAME} -p "Ritratto maschile, luce calda, grana pellicola"

  # con due reference images + stile manga
  ${TOOL_NAME} -p "Volto femminile, sorriso" -i ./img1.jpg -i ./img2.png \\
    --style manga --out ./prova
`.trim();
  console.log(help);
}

function parseCli(argv) {
  const args = argv.slice(2);
  const opts = {
    prompt: null,
    negative: null,
    images: [],
    out: "./out",
    style: "default",
    width: 1024,
    height: 1024,
    steps: 20,
    cfg: 7,
    seed: -1,
    checkpoint: null,
    ipAdapterWeight: 0.65,
    server: "http://127.0.0.1:8188",
    noServer: false,
    dryRun: false,
    force: false,
    json: false,
    datasource: null,
    help: false,
    version: false,
  };

  let i = 0;
  while (i < args.length) {
    const a = args[i];
    switch (a) {
      case "-h":
      case "--help":
        opts.help = true; i++; break;
      case "-v":
      case "--version":
        opts.version = true; i++; break;
      case "-j":
      case "--json":
        opts.json = true; i++; break;
      case "--datasource":
        opts.datasource = (args[i + 1] && !args[i + 1].startsWith("--")) ? args[++i] : "default";
        i++; break;
      case "-p":
      case "--prompt":
        opts.prompt = args[++i] ?? null; i++; break;
      case "-n":
      case "--negative":
        opts.negative = args[++i] ?? null; i++; break;
      case "-i":
      case "--image": {
        const v = args[++i];
        if (v) opts.images.push(v);
        i++; break;
      }
      case "-o":
      case "--out":
        opts.out = args[++i] ?? opts.out; i++; break;
      case "--style":
        opts.style = args[++i] ?? "default"; i++; break;
      case "-W":
      case "--width":
        opts.width = parseInt(args[++i], 10) || opts.width; i++; break;
      case "-H":
      case "--height":
        opts.height = parseInt(args[++i], 10) || opts.height; i++; break;
      case "-s":
      case "--steps":
        opts.steps = parseInt(args[++i], 10) || opts.steps; i++; break;
      case "-c":
      case "--cfg":
        opts.cfg = parseFloat(args[++i]) || opts.cfg; i++; break;
      case "-S":
      case "--seed":
        opts.seed = parseInt(args[++i], 10); opts.seed = isNaN(opts.seed) ? -1 : opts.seed; i++; break;
      case "-m":
      case "--checkpoint":
        opts.checkpoint = args[++i] ?? null; i++; break;
      case "--ip-adapter-weight":
        opts.ipAdapterWeight = parseFloat(args[++i]) || opts.ipAdapterWeight; i++; break;
      case "--server":
        opts.server = args[++i] ?? opts.server; i++; break;
      case "--no-server":
        opts.noServer = true; i++; break;
      case "--dry-run":
        opts.dryRun = true; opts.noServer = true; i++; break;
      case "-f":
      case "--force":
        opts.force = true; i++; break;
      default:
        if (a.startsWith("--datasource=")) {
          opts.datasource = a.slice("--datasource=".length) || "default";
          i++; break;
        }
        if (!a.startsWith("--") && !opts.prompt) {
          // primo argomento non-opzione come prompt implicito
          opts.prompt = a;
        }
        i++; break;
    }
  }
  return opts;
}

// ============================================================================
// Helpers file system
// ============================================================================
function mkdir(dir, opts) {
  if (opts.dryRun) {
    opts.logs.push({ action: "mkdir", path: dir, dry: true });
    return;
  }
  createDirectory(dir, true);
  opts.logs.push({ action: "mkdir", path: dir });
}
function writeBuf(p, buf, opts) {
  if (opts.dryRun) {
    opts.logs.push({ action: "write", path: p, dry: true, bytes: buf.length });
    return;
  }
  mkdir(path.dirname(p), opts);
  if (fileExists(p) && !opts.force) {
    opts.logs.push({ action: "skip", path: p, reason: "already exists (use --force)" });
    return p;
  }
  setFileContentSync(p, buf);
  opts.logs.push({ action: "write", path: p, bytes: buf.length });
  return p;
}

function loadStyle(name) {
  const candidates = [
    path.join(KNOWN_STYLES_DIR, `${name}.json`),
    name,
  ];
  for (const c of candidates) {
    try {
      if (fileExists(c)) {
        const raw = getFileContent(c, "utf8");
        return { ok: true, file: c, style: JSON.parse(raw) };
      }
    } catch {}
  }
  return { ok: false, file: candidates[0], style: {} };
}

// ============================================================================
// Workflow builder minimale (txt2img + IPAdapter se reference)
// ============================================================================
function buildWorkflow(opts, { checkpointName, uploadedImages = [], hasIPAdapter = false } = {}) {
  const wf = {};
  // 1) Checkpoint loader
  wf["4"] = {
    inputs: {
      ckpt_name: checkpointName || "v1-5-pruned-emaonly.safetensors",
    },
    class_type: "CheckpointLoaderSimple",
  };
  // 2) positive prompt (CLIPTextEncode)
  wf["6"] = {
    inputs: {
      text: opts.prompt || "",
      clip: ["4", 1],
    },
    class_type: "CLIPTextEncode",
  };
  // 3) negative prompt
  wf["7"] = {
    inputs: {
      text: opts.negative || "blurry, deformed, ugly, low quality, artifacts, watermark",
      clip: ["4", 1],
    },
    class_type: "CLIPTextEncode",
  };

  let conditioningPositive = ["6", 0];
  let conditioningNegative = ["7", 0];
  let modelLink = ["4", 0];

  // IPAdapter se abbiamo immagini di riferimento (e IPAdapter caricato)
  if (uploadedImages.length > 0 && hasIPAdapter) {
    // Uploaded -> LoadImage per ogni, poi IPAdapter concatenati
    let lastModel = modelLink;
    let lastClip = conditioningPositive;
    uploadedImages.forEach((imgName, idx) => {
      const loadId = `load_img_${idx}`;
      const ipId = `ipadp_${idx}`;
      wf[loadId] = {
        inputs: {
          image: imgName,
          choose_file_to_load: "Select to show upload options",
        },
        class_type: "LoadImage",
      };
      wf[ipId] = {
        inputs: {
          weight: opts.ipAdapterWeight,
          weight_type: "standard",
          combine_embeds: "concat",
          start_at: 0,
          end_at: 1,
          embeds_scaling: "V only",
          model: lastModel,
          ipadapter: undefined, // non usiamo model separato
          image: [loadId, 0],
          clip_vision: undefined, // non usiamo
          attn_mask: undefined,
        },
        class_type: "IPAdapterAdvanced",
      };
      // Nota: IPAdapter tipicamente modifica model e/o positive.
      // Per semplicita' mappiamo l'output come il nuovo model.
      lastModel = [ipId, 0];
    });
    modelLink = lastModel;
  }

  // Empty Latent Image
  wf["5"] = {
    inputs: {
      width: opts.width,
      height: opts.height,
      batch_size: 1,
    },
    class_type: "EmptyLatentImage",
  };
  // KSampler
  wf["3"] = {
    inputs: {
      seed: opts.seed,
      steps: opts.steps,
      cfg: opts.cfg,
      sampler_name: "euler_ancestral",
      scheduler: "normal",
      denoise: 1,
      model: modelLink,
      positive: conditioningPositive,
      negative: conditioningNegative,
      latent_image: ["5", 0],
    },
    class_type: "KSampler",
  };
  // VAE Decode
  wf["2"] = {
    inputs: {
      samples: ["3", 0],
      vae: ["4", 2],
    },
    class_type: "VAEDecode",
  };
  // Save Image
  const prefix = `cmfui-gen-${Date.now()}`;
  wf["9"] = {
    inputs: {
      filename_prefix: prefix,
      images: ["2", 0],
    },
    class_type: "SaveImage",
  };
  return { workflow: wf, prefix };
}

// ============================================================================
// Entrypoint
// ============================================================================
async function main() {
  const opts = parseCli(process.argv);
  if (opts.help) { printHelp(); process.exit(0); }
  if (opts.version) { console.log(`${TOOL_NAME} v${TOOL_VERSION}`); process.exit(0); }

  const logs = [];
  opts.logs = logs;
  const ctx = {
    tool: TOOL_NAME,
    version: TOOL_VERSION,
    options: { ...opts, logs: undefined },
    prompt: opts.prompt,
    output: null,
    actions: [],
    logs,
    nextSteps: [],
  };
  if (opts.datasource) ctx.datasource = opts.datasource;

  if (!opts.prompt) {
    printHelp();
    ctx.error = "prompt_missing";
    ctx.nextSteps.push("Specifica --prompt \"testo\" o come primo argomento posizionale.");
    if (opts.json) return flushJson(ctx, 2);
    console.error("ERRORE: --prompt obbligatorio.");
    process.exit(2);
  }

  const styleLoad = loadStyle(opts.style);
  const styleInfo = styleLoad.ok ? { name: opts.style, file: styleLoad.file } : { name: opts.style, fallback: true, defaulted: true };
  const st = styleLoad.style || {};
  if (st.positive && !opts.positiveApplied) {
    opts.prompt = [opts.prompt, st.positive].filter(Boolean).join(", ");
  }
  if (st.negative && !opts.negative) {
    opts.negative = st.negative;
  }

  ctx.style = styleInfo;
  ctx.enhancedPrompt = opts.prompt;
  ctx.enhancedNegative = opts.negative;

  // 1. Se --dry-run / --no-server -> non contattare nulla
  if (opts.noServer) {
    ctx.mode = "dry-run";
    ctx.workflowPreview = buildWorkflow(opts, { checkpointName: opts.checkpoint || "(fallback)" });
    if (!opts.dryRun) {
      mkdir(path.resolve(opts.out), opts);
    }
    ctx.nextSteps.push(
      "Avvia ComfyUI (yarn doctor:fix se necessario), poi rilancia questo comando senza --dry-run per generare l'immagine."
    );
    if (opts.json) return flushJson(ctx, 0);
    console.log(`[dry] ${TOOL_NAME}: workflow simulato (prompt=${JSON.stringify(opts.prompt.slice(0, 60))}, ref=${opts.images.length})`);
    console.log(`[dry] Reference images: ${opts.images.join(", ") || "(nessuna)"}`);
    console.log(`[dry] Output dir simulata: ${path.resolve(opts.out)}`);
    process.exit(0);
  }

  // 2. Client ComfyUI
  const client = new ComfyUIClient({ baseUrl: opts.server });
  const health = await client.healthCheck();
  if (!health.available) {
    ctx.error = "comfyui_unreachable";
    ctx.errorDetails = health;
    ctx.nextSteps.push("ComfyUI non raggiungibile: avvia server con 'yarn doctor:fix' o indica --server <url>.");
    if (opts.json) return flushJson(ctx, 2);
    console.error("ERRORE: ComfyUI non raggiungibile su", opts.server);
    process.exit(2);
  }
  ctx.health = { available: true, server: opts.server };

  // 3. Lista modelli e scegli checkpoint
  let checkpointName = opts.checkpoint;
  let hasIPAdapter = false;
  try {
    const info = await client.getModels();
    const ckptLoader = info?.CheckpointLoaderSimple?.input?.required?.ckpt_name?.[0] || [];
    if (!checkpointName) {
      checkpointName =
        ckptLoader.find((n) => /realistic/i.test(n)) ||
        ckptLoader.find((n) => /dreamshaper/i.test(n)) ||
        ckptLoader[0] ||
        "v1-5-pruned-emaonly.safetensors";
    }
    const ipNode = info?.IPAdapterAdvanced || info?.IPAdapter || info?.IPAdapterSimple;
    hasIPAdapter = !!ipNode;
    logs.push({
      action: "probed",
      checkpoints: ckptLoader.length,
      hasIPAdapter,
      chosenCheckpoint: checkpointName,
    });
  } catch (e) {
    logs.push({ action: "probe_failed", error: e.message });
  }
  ctx.checkpoint = checkpointName;
  ctx.hasIPAdapter = hasIPAdapter;

  // 4. Upload immagini di riferimento (se file locali)
  const uploadedImages = [];
  for (const img of opts.images || []) {
    if (/^https?:\/\//i.test(img)) {
      // se URL -> assumiamo gia' uploadato con nome file corrispondente o ignora
      const name = path.basename(decodeURIComponent(img.split("?")[0])) || "remote.jpg";
      uploadedImages.push(name);
      logs.push({ action: "upload_skip", source: img, assumedFilename: name, note: "URL fornito, usato come filename" });
      continue;
    }
    const abs = path.isAbsolute(img) ? img : path.resolve(process.cwd(), img);
    if (!fileExists(abs)) {
      logs.push({ action: "upload_missing", path: abs });
      continue;
    }
    try {
      const r = await client.uploadImage(abs, { overwrite: true });
      uploadedImages.push(r.name || path.basename(abs));
      logs.push({ action: "upload_ok", path: abs, remoteName: r.name });
    } catch (e) {
      logs.push({ action: "upload_fail", path: abs, error: e.message });
    }
  }

  // 5. Workflow + queue
  const { workflow, prefix } = buildWorkflow(opts, { checkpointName, uploadedImages, hasIPAdapter });
  ctx.prefix = prefix;
  ctx.workflow = workflow;
  logs.push({ action: "queue_prompt", prefix });

  let history = null;
  try {
    const { promptId } = await client.queuePrompt(workflow);
    ctx.promptId = promptId;
    console.log(`[info] promptId=${promptId} — attendi completamento (max 10min)...`);
    history = await client.waitForCompletion(promptId, {
      onProgress: ({ elapsed }) => {
        if ((elapsed / 1000) % 10 === 0) {
          // polling silenzioso, non stampare in loop
        }
      },
    });
    logs.push({ action: "done", promptId });
  } catch (err) {
    const msg = err instanceof ComfyUIClientError ? err.message : String(err);
    ctx.error = "generation_failed";
    ctx.errorDetails = msg;
    ctx.nextSteps.push("Verifica che il workflow sia valido (i nodi IPAdapter potrebbero non essere installati).");
    if (opts.json) return flushJson(ctx, 1);
    console.error("ERRORE generazione:", msg);
    process.exit(1);
  }

  // 6. Recupero immagini e scritture
  const written = [];
  if (history?.outputs) {
    for (const [nodeId, out] of Object.entries(history.outputs)) {
      const images = out.images || [];
      for (let k = 0; k < images.length; k++) {
        const im = images[k];
        try {
          const buf = await client.getImage(im.filename, im.subfolder, im.type);
          const ext = path.extname(im.filename) || ".png";
          const outName = `${prefix}_${nodeId}_${k}${ext}`;
          const outPath = path.resolve(process.cwd(), opts.out, outName);
          const res = writeBuf(outPath, buf, opts);
          if (res) written.push(res);
        } catch (e) {
          logs.push({ action: "download_fail", node: nodeId, index: k, error: e.message });
        }
      }
    }
  }
  ctx.output = {
    outDir: path.resolve(process.cwd(), opts.out),
    files: written,
  };
  ctx.nextSteps.push(`Generazione completata: ${written.length} file scritti in ${path.resolve(opts.out)}`);

  if (opts.json) return flushJson(ctx, written.length > 0 ? 0 : 2);
  console.log(`[ok] ${written.length} immagini scritte in ${path.resolve(opts.out)}`);
  for (const w of written) console.log(`   - ${w}`);
  process.exit(written.length > 0 ? 0 : 2);
}

function flushJson(obj, code) {
  console.log(JSON.stringify(obj, null, 2));
  process.exit(code);
}

main().catch((e) => {
  console.error("FATAL:", e?.message || String(e));
  process.exit(1);
});
