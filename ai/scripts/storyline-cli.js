#!/usr/bin/env node
/**
 * @ares/comics — CLI di analisi storyline/narrazione per progetti comics.
 *
 * Sottocomandi disponibili:
 *   all        (default) Esegue status + plot + lint + coerenza in sequenza
 *   status     Report completamento: trame, personaggi, numeri
 *   plot       Analisi buchi di trama
 *   lint       Errori di sintassi / linguistici
 *   coherence  Coerenza struttura /numbers vs /storyline-md (o /trama-md)
 *
 * Opzioni:
 *   --save-tasks             Salva ogni problema come checklist in /tasks/*.md
 *   --fix                    Tenta auto-risoluzioni automatiche (stub, placeholder)
 *   --tasks-dir <path>       Directory tasks (default: /tasks)
 *   --storyline-dir <path>   Override directory narrative (default: storyline-md | trama-md)
 *   --numbers-dir <path>     Override directory numbers (default: numbers)
 *   --characters-dir <path>  Override directory personaggi (default: characters)
 *   --dry-run                Simula --fix, non scrive modifiche
 *   --json, -j               Output JSON
 *   --datasource[=<id>]      Aggiunge 'datasource' all'output JSON
 *   --provider <id>          Forza provider AI (sample, opencode, aider, ...)
 *   --no-ai                  Disabilita AI (solo euristiche locali)
 *   --core-path <path>       Path a @ares/core (default: auto-detect workspace)
 *   --project-path <path>    Path progetto (default: cwd)
 *   -h, --help               Aiuto
 *   -v, --version            Versione
 */

import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { inspect as utilInspect } from "node:util";
import { fileExists, createDirectory, getFileContent, getFiles, setFileContentSync } from "@ares/files";

import * as ai3rdPartyNS from "@ares/ai-3rd-party";
const ai3rdParty = (ai3rdPartyNS.default && Object.keys(ai3rdPartyNS.default).length > 1)
  ? ai3rdPartyNS.default
  : Object.assign({}, ai3rdPartyNS, (ai3rdPartyNS.default || {}));
const {
  runCapability = (async () => ({ ok: false, error: "missing_runCapability", result: { note: "fallback" } })),
  bootstrapCliProvidersFromConfig = (async () => ({ ok: false, error: "missing_bootstrap" })),
  listProviders = (() => []),
  getProvider = (() => null),
} = ai3rdParty;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const TOOL_VERSION = "1.0.0";
const TOOL_NAME = "ares-storyline";
const AI_WAIT_BANNER =
  "ATTENZIONE: l'operazione può richiedere tempi d'attesa variabili dipendentemente dalla grandezza del progetto e dalla difficoltà del compito.";

// ============================================================================
// CLI parsing
// ============================================================================
function printHelp() {
  const h = `
------------------------------------------------------------
 ${TOOL_NAME} v${TOOL_VERSION}
 Analisi storyline e coerenza per progetti @ares/comics.
------------------------------------------------------------

${AI_WAIT_BANNER}

USO:
  ${TOOL_NAME} [all|status|plot|lint|coherence] [opzioni]

SOTTOCOMANDI:
  all        (default) Tutte le analisi in sequenza.
  status     Percentuale completamento (trama, personaggi, numeri).
  plot       Analisi buchi di trama.
  lint       Errori di sintassi e linguistici.
  coherence  Coerenza dati /numbers vs contenuti /storyline-md.

OPZIONI:
  --project-path <path>      Path progetto (default: cartella corrente).
  --storyline-dir <path>     Override directory narrative
                              (default: <progetto>/storyline-md o <progetto>/trama-md).
  --numbers-dir <path>       Override directory numbers (default: numbers).
  --characters-dir <path>    Override personaggi (default: characters).
  --tasks-dir <path>         Directory tasks output (default: tasks).
  --core-path <path>         Path a @ares/core (auto-detect se omesso).
  --save-tasks               Salva problemi come tasks/*.md (checkbox - [ ]).
  --fix                      Tenta auto-risoluzioni.
  --dry-run                  Simula --fix / --save-tasks senza scrivere.
  --provider <id>            Forza provider AI (sample/opencode/aider/openai).
  --no-ai                    Sola analisi euristica locale, senza chiamate AI.
  --json, -j                 Output JSON.
  --datasource[=<id>]        Annotazione datasource in JSON.
  -h, --help                 Questo messaggio.
  -v, --version              Versione.

ESEMPI:
  cd /progetti/rufus
  ${TOOL_NAME} status
  ${TOOL_NAME} all --save-tasks --fix
  ${TOOL_NAME} plot --no-ai
  ${TOOL_NAME} coherence --json --datasource=main
`.trim();
  console.log(h);
}

function parseCli(argv) {
  const args = argv.slice(2);
  const commands = ["all", "status", "plot", "lint", "coherence"];
  const opts = {
    command: "all",
    projectPath: process.cwd(),
    storylineDir: null,
    numbersDir: null,
    charactersDir: null,
    tasksDir: null,
    corePath: null,
    saveTasks: false,
    fix: false,
    dryRun: false,
    provider: null,
    noAi: false,
    json: false,
    datasource: null,
    help: false,
    version: false,
  };

  let i = 0;
  let positionalSet = false;
  while (i < args.length) {
    const a = args[i];
    if (!a.startsWith("-") && !positionalSet && commands.includes(a)) {
      opts.command = a;
      positionalSet = true;
      i++; continue;
    }
    switch (a) {
      case "-h": case "--help":
        opts.help = true; i++; break;
      case "-v": case "--version":
        opts.version = true; i++; break;
      case "-j": case "--json":
        opts.json = true; i++; break;
      case "--datasource":
        opts.datasource = args[i+1] && !args[i+1].startsWith("--") ? args[++i] : "default";
        i++; break;
      case "--project-path": opts.projectPath = args[++i] ?? opts.projectPath; i++; break;
      case "--storyline-dir": opts.storylineDir = args[++i] ?? opts.storylineDir; i++; break;
      case "--numbers-dir": opts.numbersDir = args[++i] ?? opts.numbersDir; i++; break;
      case "--characters-dir": opts.charactersDir = args[++i] ?? opts.charactersDir; i++; break;
      case "--tasks-dir": opts.tasksDir = args[++i] ?? opts.tasksDir; i++; break;
      case "--core-path": opts.corePath = args[++i] ?? opts.corePath; i++; break;
      case "--save-tasks": opts.saveTasks = true; i++; break;
      case "--fix": opts.fix = true; i++; break;
      case "--dry-run": opts.dryRun = true; i++; break;
      case "--provider": opts.provider = args[++i] ?? opts.provider; i++; break;
      case "--no-ai": opts.noAi = true; i++; break;
      default:
        if (a.startsWith("--datasource=")) {
          opts.datasource = a.slice("--datasource=".length) || "default";
          i++; break;
        }
        // ignora argomenti non riconosciuti
        i++; break;
    }
  }
  return opts;
}

// ============================================================================
// Issue / Reporter stile eslint
// ============================================================================
let ISSUE_COUNTER = 0;
const ISSUES = [];

function issue(opts) {
  ISSUE_COUNTER++;
  const it = {
    id: ISSUE_COUNTER,
    severity: opts.severity || "warn",
    code: opts.code || "STORYLINE-000",
    message: opts.message || "",
    file: opts.file || null,
    line: opts.line || null,
    column: opts.column || null,
    category: opts.category || "general",
    suggest: opts.suggest || null,
    autoFixable: opts.autoFixable || false,
    context: opts.context || null,
  };
  ISSUES.push(it);
  return it;
}

function formatIssue(it) {
  const sevMap = { error: "error", warn: "warning", info: "info" };
  const sev = sevMap[it.severity] || "warning";
  const loc = it.file ? `${it.file}${it.line ? `:${it.line}` : ""}${it.column ? `:${it.column}` : ""} — ` : "";
  return `  ${it.id.toString().padStart(3, " ")}  ${sev.padEnd(7)} ${it.code.padEnd(18)} ${loc}${it.message}`;
}

function printReport(opts, ctx) {
  const cmds = ctx.commands || {};
  for (const key of Object.keys(cmds)) {
    const c = cmds[key];
    console.log(`\n=== ${key.toUpperCase()} ===`);
    if (typeof c.summary === "object") console.log(utilInspect(c.summary, { colors: true, depth: 3, compact: false }));
    else console.log(c.summary);
  }
  if (ISSUES.length === 0) {
    console.log("\n✅ Nessun problema rilevato.");
    return;
  }
  console.log("\n📋 Report problemi (stile eslint, numerati):");
  for (const it of ISSUES) console.log(formatIssue(it));
  console.log(
    `\n${ISSUES.filter(i => i.severity === "error").length} errori, ` +
    `${ISSUES.filter(i => i.severity === "warn").length} warning, ` +
    `${ISSUES.filter(i => i.severity === "info").length} info. ` +
    `Auto-fixabili: ${ISSUES.filter(i => i.autoFixable).length}.`
  );
  if (opts.saveTasks) console.log(`📝 Tasks salvati in ${path.resolve(ctx.tasksDir)}`);
  if (opts.fix) console.log(`🔧 Applicati auto-fix (${ctx.fixesApplied} di ${ISSUES.filter(i => i.autoFixable).length} possibili).`);
}

// ============================================================================
// File system helpers + auto-fix / tasks
// ============================================================================
function safeReadDir(d) { try { return getFiles(d, /.*/, "*", false); } catch { return []; } }
function safeReadText(p) { try { return getFileContent(p, "utf8"); } catch { return null; } }
function safeReadJson(p) { try { return JSON.parse(getFileContent(p, "utf8")); } catch { return null; } }
function ensureDir(dir, ctx) {
  if (fileExists(dir)) return;
  if (ctx.opts.dryRun) {
    ctx.actions.push({ type: "mkdir", dry: true, path: dir });
    return;
  }
  createDirectory(dir, true);
  ctx.actions.push({ type: "mkdir", path: dir });
}
function writeText(p, content, ctx) {
  if (ctx.opts.dryRun) {
    ctx.actions.push({ type: "write", dry: true, path: p, bytes: content.length });
    return;
  }
  ensureDir(path.dirname(p), ctx);
  setFileContentSync(p, content, "utf8");
  ctx.actions.push({ type: "write", path: p, bytes: content.length });
}
function exists(p) { return fileExists(p); }

// ============================================================================
// Auto-detect paths progetto
// ============================================================================
function resolvePaths(opts) {
  const root = path.resolve(opts.projectPath);
  const tryDir = (candidates) => {
    for (const c of candidates) {
      const p = path.resolve(root, c);
      if (exists(p)) return p;
    }
    return null;
  };
  const storylineDir = opts.storylineDir
    ? path.resolve(root, opts.storylineDir)
    : tryDir(["storyline-md", "trama-md"]);
  const numbersDir = path.resolve(root, opts.numbersDir || "numbers");
  const charactersDir = path.resolve(root, opts.charactersDir || "characters");
  const tasksDir = path.resolve(root, opts.tasksDir || "tasks");
  let corePath = opts.corePath;
  if (!corePath) {
    // prova: node_modules/@ares/core (dipendenza) oppure vicino
    const a = path.resolve(root, "node_modules/@ares/core");
    const b = path.resolve(root, "../core");
    const c = path.resolve(__dirname, "../../../core");
    corePath = exists(a) ? a : exists(b) ? b : exists(c) ? c : null;
  }
  return { root, storylineDir, numbersDir, charactersDir, tasksDir, corePath };
}

// ============================================================================
// ANALYSIS 1: STATUS completamento
// ============================================================================
function analyzeStatus(paths, ctx) {
  const summary = {
    storylineFiles: [], characterFiles: [], numberDirs: [],
    completion: { storyline: 0, characters: 0, numbers: 0, overall: 0 },
  };
  if (paths.storylineDir && exists(paths.storylineDir)) {
    const walk = (d, base = d) => {
      for (const ent of safeReadDir(d)) {
        const full = path.join(d, ent.name);
        if (ent.isDirectory()) walk(full, base);
        else if (/\.(md|txt|markdown)$/i.test(ent.name)) {
          summary.storylineFiles.push(path.relative(paths.root, full));
        }
      }
    };
    walk(paths.storylineDir);
  } else {
    issue({ severity: "error", code: "STATUS-001", category: "status",
      message: "Directory storyline non trovata (ne' storyline-md ne' trama-md).",
      file: paths.storylineDir, autoFixable: true,
      suggest: "Crea la cartella /storyline-md con Intro.md, numeri, personaggi." });
  }
  // personaggi
  if (exists(paths.charactersDir)) {
    for (const ent of safeReadDir(paths.charactersDir)) {
      if (ent.isDirectory()) {
        const rel = path.relative(paths.root, path.join(paths.charactersDir, ent.name));
        summary.characterFiles.push(rel);
      }
    }
  }
  // numeri
  if (exists(paths.numbersDir)) {
    for (const ent of safeReadDir(paths.numbersDir)) {
      if (ent.isDirectory() && /^\d+$/.test(ent.name)) {
        summary.numberDirs.push(ent.name);
      }
    }
  }
  // Stime completamento euristiche
  const numCount = summary.numberDirs.length;
  const expectedStoryPerNum = 2; // Intro.md + 1 per numero
  const expectedTotalStory = Math.max(1, numCount) * expectedStoryPerNum;
  const sPct = summary.storylineFiles.length ?
    Math.min(100, Math.round((summary.storylineFiles.length / Math.max(1, expectedTotalStory)) * 100)) : 0;
  const cPct = summary.characterFiles.length ?
    Math.min(100, Math.round((summary.characterFiles.length / Math.max(2, summary.characterFiles.length || 1)) * 100)) : 0;
  const nPct = numCount ? Math.min(100, numCount * 10) : 0;
  summary.completion = {
    storyline: sPct, characters: cPct, numbers: nPct,
    overall: Math.round((sPct + cPct + nPct) / 3),
  };

  // Problemi specifici
  if (summary.storylineFiles.length === 0 && paths.storylineDir) {
    issue({ severity: "warn", code: "STATUS-002", category: "status",
      message: "storyline-md esiste ma non contiene file .md/.txt.",
      file: path.relative(paths.root, paths.storylineDir), autoFixable: true,
      suggest: "Crea Intro.md e le schede personaggio." });
  }
  if (summary.characterFiles.length === 0) {
    issue({ severity: "warn", code: "STATUS-003", category: "status",
      message: "Nessun personaggio rilevato in characters/.",
      file: path.relative(paths.root, paths.charactersDir), autoFixable: true,
      suggest: "Crea almeno una cartella personaggio con scheda .json e .md." });
  }
  if (summary.numberDirs.length === 0) {
    issue({ severity: "warn", code: "STATUS-004", category: "status",
      message: "Nessun numero presente in numbers/.",
      file: path.relative(paths.root, paths.numbersDir), autoFixable: true,
      suggest: "Usa ares-comics-new-number per creare il primo numero." });
  }

  // Auto-fix status (crea directories minime)
  if (ctx.opts.fix) {
    if (!paths.storylineDir) {
      ensureDir(path.resolve(paths.root, "storyline-md"), ctx);
      writeText(path.resolve(paths.root, "storyline-md/Intro.md"), `# Intro\n\nIntroduzione al progetto ${path.basename(paths.root)}.\n`, ctx);
      ctx.fixesApplied++;
    }
    ensureDir(paths.charactersDir, ctx);
    ensureDir(paths.numbersDir, ctx);
    ensureDir(path.resolve(paths.root, "build"), ctx);
    ensureDir(path.resolve(paths.root, "dist"), ctx);
  }

  ctx.commands.status = { summary };
  return summary;
}

// ============================================================================
// ANALYSIS 2: PLOT holes (euristica + AI se disponibile)
// ============================================================================
async function analyzePlot(paths, ctx) {
  const summary = { holes: [], rules: [], ai: null };
  const storyFiles = [];
  if (paths.storylineDir) {
    const walk = (d) => {
      for (const ent of safeReadDir(d)) {
        const full = path.join(d, ent.name);
        if (ent.isDirectory()) walk(full);
        else if (/\.(md|txt|markdown)$/i.test(ent.name)) {
          const txt = safeReadText(full);
          if (txt != null) storyFiles.push({ file: full, text: txt });
        }
      }
    };
    walk(paths.storylineDir);
  }

  // Regole euristiche semplici
  for (const sf of storyFiles) {
    const name = path.basename(sf.file);
    const rel = path.relative(paths.root, sf.file);
    const text = sf.text || "";
    if (text.trim().length < 80) {
      issue({ severity: "warn", code: "PLOT-001", category: "plot",
        message: `File narrativo troppo corto (<80 caratteri): "${name}".`,
        file: rel, autoFixable: true,
        suggest: "Espandi la descrizione della scena o della scheda personaggio." });
      summary.holes.push({ type: "too_short", file: rel });
    }
    // nomi personaggi menzionati ma senza scheda
    const namesFound = new Set();
    // characters noti
    const charDirs = safeReadDir(paths.charactersDir).filter(e => e.isDirectory()).map(e => e.name.toLowerCase());
    const nameRegex = /\b([A-Z][a-zàèéìòù']{2,}(?:\s+[A-Z][a-zàèéìòù']{2,}){0,2})\b/g;
    let m;
    while ((m = nameRegex.exec(text)) !== null) {
      namesFound.add(m[1]);
    }
    for (const name of namesFound) {
      const lower = name.toLowerCase().split(/\s+/)[0];
      if (charDirs.length > 0 && !charDirs.includes(lower) &&
          !/^(il|lo|la|i|gli|le|un|uno|una|intro|numero|riassunto|capitolo|prologo|epilogo)$/.test(lower)) {
        issue({ severity: "warn", code: "PLOT-002", category: "plot",
          message: `Personaggio "${name}" citato ma scheda personaggio non trovata in characters/.`,
          file: rel, autoFixable: true,
          suggest: `Crea characters/${lower}/ con scheda json + md.` });
        summary.holes.push({ type: "missing_character", name, file: rel });
      }
    }
    // TODO in futuro: riferimenti incrociati a numeri
  }

  if (ctx.opts.noAi) {
    ctx.commands.plot = { summary };
    return summary;
  }

  // Chiamata AI se disponibile (analisi buchi di trama)
  try {
    const concat = storyFiles.map(f => `\n=== ${path.relative(paths.root, f.file)} ===\n${f.text}`).join("\n").slice(0, 8000);
    const aiInput = {
      goal: "analisi buchi di trama in fumetto",
      projectRoot: paths.root,
      narrativeText: concat,
      characterDirectories: safeReadDir(paths.charactersDir).filter(e=>e.isDirectory()).map(e=>e.name),
      numbers: safeReadDir(paths.numbersDir).filter(e=>e.isDirectory() && /^\d+$/.test(e.name)).map(e=>e.name),
      format: "JSON con array { type, location, severity, description, suggestion }"
    };
    const res = await runCapability("analyze_project", aiInput, {
      provider: ctx.opts.provider || undefined,
      projectId: `storyline-${path.basename(paths.root)}`,
    });
    if (res?.ok) {
      summary.ai = { provider: res.provider, tokens: res.tokensCharged };
      const raw = res.result?.rawOutput || res.result?.note || "";
      if (raw) summary.ai.summary = raw.slice(0, 2000);
    }
  } catch (e) {
    summary.ai = { error: e?.message || String(e), fallback: "euristiche locali" };
  }

  if (ctx.opts.fix) {
    for (const it of ISSUES.filter(i => i.code === "PLOT-002" && i.autoFixable)) {
      const nameMatch = it.message.match(/Personaggio\s+"([^"]+)"/);
      if (!nameMatch) continue;
      const name = nameMatch[1];
      const slug = name.toLowerCase().split(/\s+/)[0];
      const dir = path.join(paths.charactersDir, slug);
      ensureDir(dir, ctx);
      const mdPath = path.join(dir, `${slug}.md`);
      const jsonPath = path.join(dir, `${slug}.json`);
      if (!exists(mdPath)) writeText(mdPath, `# ${name}\n\nScheda personaggio — in lavorazione.\n`, ctx);
      if (!exists(jsonPath)) writeText(jsonPath, JSON.stringify({
        id: slug, name, physical: { description: "" },
        personality: { traits: [] }, voice: { tone: "" }
      }, null, 2), ctx);
      ctx.fixesApplied++;
    }
  }

  ctx.commands.plot = { summary };
  return summary;
}

// ============================================================================
// ANALYSIS 3: LINT sintassi / lingua
// ============================================================================
function analyzeLint(paths, ctx) {
  const summary = { filesChecked: 0, stats: { doubleSpaces: 0, unclosedQuotes: 0, todoCount: 0, longLines: 0 } };
  if (!paths.storylineDir) {
    ctx.commands.lint = { summary };
    return summary;
  }
  const walk = (d) => {
    for (const ent of safeReadDir(d)) {
      const full = path.join(d, ent.name);
      if (ent.isDirectory()) { walk(full); continue; }
      if (!/\.(md|txt|markdown)$/i.test(ent.name)) continue;
      const text = safeReadText(full);
      if (text == null) continue;
      summary.filesChecked++;
      const rel = path.relative(paths.root, full);
      const lines = text.split(/\r?\n/);
      lines.forEach((line, idx) => {
        const num = idx + 1;
        const col = (line.match(/^\s*/) || [""])[0].length + 1;
        if (/  +/.test(line)) {
          summary.stats.doubleSpaces++;
          issue({ severity: "info", code: "LINT-001", category: "lint",
            message: "Spazi doppi consecutivi.", file: rel, line: num, column: col, autoFixable: true });
        }
        if (line.length > 120) {
          summary.stats.longLines++;
          issue({ severity: "warn", code: "LINT-002", category: "lint",
            message: `Riga troppo lunga (${line.length} caratteri, max consigliato 120).`,
            file: rel, line: num, column: 1, autoFixable: true });
        }
        // virgolette sbilanciate (banale): conteggio " dispari
        const q = line.match(/"/g);
        if (q && q.length % 2 === 1) {
          summary.stats.unclosedQuotes++;
          issue({ severity: "warn", code: "LINT-003", category: "lint",
            message: "Virgolette probabilmente sbilanciate (conteggio dispari).",
            file: rel, line: num, column: col });
        }
        if (/TODO|FIXME|XXX/i.test(line)) {
          summary.stats.todoCount++;
          issue({ severity: "info", code: "LINT-004", category: "lint",
            message: `Marcatore lavoro in sospeso trovato: ${(line.match(/TODO|FIXME|XXX/i) || [])[0]}.`,
            file: rel, line: num, column: col });
        }
      });
    }
  };
  walk(paths.storylineDir);
  // anche le schede json personaggi
  for (const c of safeReadDir(paths.charactersDir).filter(e => e.isDirectory())) {
    const dir = path.join(paths.charactersDir, c.name);
    for (const ent of safeReadDir(dir)) {
      if (!ent.isFile() || !/\.(json|md)$/i.test(ent.name)) continue;
      const full = path.join(dir, ent.name);
      const rel = path.relative(paths.root, full);
      if (/\.json$/i.test(ent.name)) {
        try { JSON.parse(getFileContent(full, "utf8")); }
        catch (e) {
          const m = String(e.message || "").match(/position\s+(\d+)/i);
          const pos = m ? parseInt(m[1], 10) : 0;
          issue({ severity: "error", code: "LINT-005", category: "lint",
            message: `JSON sintatticamente non valido: ${e.message}.`,
            file: rel, line: pos > 0 ? 1 : undefined, column: pos > 0 ? pos : undefined, autoFixable: false,
            suggest: "Verifica sintassi JSON con linter online o VS Code." });
        }
      }
    }
  }

  if (ctx.opts.fix) {
    for (const it of ISSUES.filter(i => (i.code === "LINT-001" || i.code === "LINT-002") && i.file)) {
      const abs = path.resolve(paths.root, it.file);
      const txt = safeReadText(abs);
      if (txt == null) continue;
      let fixed = txt;
      if (it.code === "LINT-001") fixed = fixed.replace(/  +/g, " ");
      if (it.code === "LINT-002") fixed = fixed.split(/\r?\n/).map(l => l.replace(/(.{118})(?=.)/g, "$1\n")).join("\n");
      if (fixed !== txt) { writeText(abs, fixed, ctx); ctx.fixesApplied++; }
    }
  }

  ctx.commands.lint = { summary };
  return summary;
}

// ============================================================================
// ANALYSIS 4: COHERENCE numbers vs storyline
// ============================================================================
function analyzeCoherence(paths, ctx) {
  const summary = { numberCount: 0, storyNumberCount: 0, mismatches: [], missingDialogs: 0, missingIndex: 0 };
  const numbers = safeReadDir(paths.numbersDir)
    .filter(e => e.isDirectory() && /^\d+$/.test(e.name))
    .map(e => e.name)
    .sort();
  summary.numberCount = numbers.length;

  // Mappa personaggi menzionati in each number file dialogues
  const perNumDialogueChars = new Map();

  // Check ogni numero
  for (const n of numbers) {
    const dir = path.join(paths.numbersDir, n);
    const pages = safeReadDir(dir).filter(e => e.isDirectory() && /^\d+$/.test(e.name)).map(e => e.name);
    for (const p of pages) {
      const pd = path.join(dir, p);
      const rel = path.relative(paths.root, pd);
      const idx = path.join(pd, "index.json");
      const dlg = path.join(pd, "dialogs.json");
      if (!exists(idx)) {
        summary.missingIndex++;
        issue({ severity: "error", code: "COHER-001", category: "coherence",
          message: `Pagina ${n}/${p} senza index.json.`,
          file: `${rel}/index.json`, autoFixable: true });
      }
      if (!exists(dlg)) {
        summary.missingDialogs++;
        issue({ severity: "warn", code: "COHER-002", category: "coherence",
          message: `Pagina ${n}/${p} senza dialogs.json.`,
          file: `${rel}/dialogs.json`, autoFixable: true });
      } else {
        const data = safeReadJson(dlg);
        if (data && Array.isArray(data.dialogs || data)) {
          const arr = Array.isArray(data) ? data : (data.dialogs || []);
          for (const d of arr) {
            if (d.character) (perNumDialogueChars.get(n) || perNumDialogueChars.set(n, new Set()).get(n)).add(d.character);
          }
        }
      }
      // images/ obbligatoria
      const images = path.join(pd, "images");
      if (!exists(images)) {
        issue({ severity: "warn", code: "COHER-003", category: "coherence",
          message: `Cartella images/ mancante in pagina ${n}/${p}.`,
          file: `${rel}/images`, autoFixable: true });
      }
    }
  }

  // Coerenza con storyline-md: per ogni numero in `numbers/` ci deve essere un file corrispondente
  const storyNames = new Set();
  if (paths.storylineDir) {
    const walk = (d) => {
      for (const ent of safeReadDir(d)) {
        const full = path.join(d, ent.name);
        if (ent.isDirectory()) { walk(full); continue; }
        if (!/\.(md|txt|markdown)$/i.test(ent.name)) continue;
        const base = ent.name;
        storyNames.add(base);
      }
    };
    walk(paths.storylineDir);
  }
  summary.storyNumberCount = [...storyNames].filter(n => /#\d{2,}/.test(n) || /numero\s*\d/i.test(n)).length;

  for (const n of numbers) {
    const patterns = [new RegExp(`#?0*${n}`), new RegExp(`numero\\s*0*${n}`, "i")];
    const found = [...storyNames].some(s => patterns.some(p => p.test(s)));
    if (!found) {
      summary.mismatches.push({ number: n, issue: "missing_story" });
      issue({ severity: "warn", code: "COHER-004", category: "coherence",
        message: `Numero ${n} esiste in numbers/ ma non c'è un file trama corrispondente in storyline-md.`,
        file: `numbers/${n}`, autoFixable: true,
        suggest: `Crea storyline-md/#0${n} <titolo>.md o simile.` });
    }
  }

  // Check personaggi in dialoghi: devono esistere in characters/
  const charDirs = new Set(safeReadDir(paths.charactersDir).filter(e=>e.isDirectory()).map(e=>e.name.toLowerCase()));
  for (const [num, set] of perNumDialogueChars.entries()) {
    for (const ch of set) {
      const c = String(ch).toLowerCase();
      if (c && !charDirs.has(c) && c !== "narrator" && c !== "narratore") {
        issue({ severity: "warn", code: "COHER-005", category: "coherence",
          message: `Personaggio "${ch}" presente in dialogs di numero ${num} ma scheda personaggio mancante.`,
          file: `numbers/${num}`, autoFixable: true,
          suggest: `Crea characters/${c}/ con scheda JSON + MD.` });
      }
    }
  }

  // numbers/index.json deve contenere tutti i numeri
  const idxPath = path.join(paths.numbersDir, "index.json");
  if (!exists(idxPath)) {
    issue({ severity: "warn", code: "COHER-006", category: "coherence",
      message: "numbers/index.json non trovato.",
      file: "numbers/index.json", autoFixable: true,
      suggest: "Ricrealo con la lista dei numeri." });
  } else {
    const data = safeReadJson(idxPath);
    const list = Array.isArray(data) ? data : (data?.numbers || []);
    const listed = new Set(list.map(x => String(typeof x === "object" ? x.id : x).padStart(4, "0")));
    for (const n of numbers) {
      if (!listed.has(n)) {
        issue({ severity: "warn", code: "COHER-007", category: "coherence",
          message: `Numero ${n} non elencato in numbers/index.json.`,
          file: "numbers/index.json", line: 1, autoFixable: true });
      }
    }
  }

  if (ctx.opts.fix) {
    for (const it of ISSUES.filter(i => i.autoFixable && i.code.startsWith("COHER-"))) {
      const c = it.code;
      if (c === "COHER-001" && it.file) {
        writeText(path.resolve(paths.root, it.file), JSON.stringify({
          id: "scene", scenes: [{ id: 1, panels: 3, framing: "mezzo-piano" }]
        }, null, 2), ctx);
        ctx.fixesApplied++;
      } else if (c === "COHER-002" && it.file) {
        writeText(path.resolve(paths.root, it.file), JSON.stringify({ dialogs: [] }, null, 2), ctx);
        ctx.fixesApplied++;
      } else if (c === "COHER-003" && it.file) {
        ensureDir(path.resolve(paths.root, it.file), ctx);
        ctx.fixesApplied++;
      } else if (c === "COHER-004") {
        const nMatch = it.message.match(/Numero\s+(\d+)/);
        if (nMatch) {
          const n = nMatch[1];
          const out = path.join(paths.storylineDir || path.join(paths.root, "storyline-md"), `#${n.padStart(4,"0")}  numero-${n}.md`);
          writeText(out, `# Numero ${n}\n\nTrama del numero ${n} — da sviluppare.\n`, ctx);
          ctx.fixesApplied++;
        }
      } else if (c === "COHER-005") {
        const m = it.message.match(/Personaggio\s+"([^"]+)"/);
        if (m) {
          const slug = m[1].toLowerCase().split(/\s+/)[0];
          const dir = path.join(paths.charactersDir, slug);
          ensureDir(dir, ctx);
          if (!exists(path.join(dir, `${slug}.md`)))
            writeText(path.join(dir, `${slug}.md`), `# ${m[1]}\n\nScheda personaggio — da completare.\n`, ctx);
          if (!exists(path.join(dir, `${slug}.json`)))
            writeText(path.join(dir, `${slug}.json`), JSON.stringify({
              id: slug, name: m[1], physical: { description: "" },
              personality: { traits: [] }, voice: { tone: "" }
            }, null, 2), ctx);
          ctx.fixesApplied++;
        }
      } else if (c === "COHER-006") {
        writeText(idxPath, JSON.stringify({ numbers: numbers.map(n => ({ id: n, title: `Numero ${Number(n)}` })) }, null, 2), ctx);
        ctx.fixesApplied++;
      } else if (c === "COHER-007") {
        const data = safeReadJson(idxPath) || { numbers: [] };
        const list = Array.isArray(data) ? data : (data.numbers || []);
        const nMatch = it.message.match(/Numero\s+(\d+)/);
        if (nMatch) {
          list.push({ id: nMatch[1].padStart(4,"0"), title: `Numero ${Number(nMatch[1])}` });
          const out = Array.isArray(data) ? list : { ...data, numbers: list };
          writeText(idxPath, JSON.stringify(out, null, 2), ctx);
          ctx.fixesApplied++;
        }
      }
    }
  }

  ctx.commands.coherence = { summary };
  return summary;
}

// ============================================================================
// Tasks writer (markdown checklist)
// ============================================================================
function saveTasks(paths, ctx) {
  if (!ctx.opts.saveTasks) return;
  ensureDir(paths.tasksDir, ctx);
  const stamp = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const slug = `${stamp.getFullYear()}${pad(stamp.getMonth()+1)}${pad(stamp.getDate())}-${pad(stamp.getHours())}${pad(stamp.getMinutes())}`;
  const byCategory = new Map();
  for (const it of ISSUES) {
    const key = it.category || "general";
    if (!byCategory.has(key)) byCategory.set(key, []);
    byCategory.get(key).push(it);
  }
  // file aggregato + file per categoria
  const allLines = [];
  allLines.push(`# Report storyline completo — ${ctx.opts.command.toUpperCase()}`);
  allLines.push("");
  allLines.push(`- Progetto: \`${path.basename(paths.root)}\``);
  allLines.push(`- Data: ${new Date().toISOString()}`);
  allLines.push(`- Problemi totali: ${ISSUES.length}`);
  allLines.push("");
  for (const [cat, arr] of byCategory.entries()) {
    allLines.push(`## ${cat.toUpperCase()} (${arr.length})`);
    allLines.push("");
    for (const it of arr) {
      const prefix = it.severity === "error" ? "🔴" : it.severity === "warn" ? "🟡" : "🔵";
      const loc = it.file ? ` (${it.file}${it.line ? `:${it.line}` : ""})` : "";
      allLines.push(`- [ ] **${prefix} #${it.id} ${it.code}** — ${it.message}${loc}`);
      if (it.suggest) allLines.push(`  > Nota: ${it.suggest}`);
    }
    allLines.push("");
  }
  const outFile = path.join(paths.tasksDir, `${slug}-${ctx.opts.command}-checklist.md`);
  writeText(outFile, allLines.join("\n"), ctx);
  ctx.tasksFile = outFile;
  // Per categoria separati
  for (const [cat, arr] of byCategory.entries()) {
    const lines = [`# ${cat.toUpperCase()} — checklist`, ""];
    for (const it of arr) {
      lines.push(`- [ ] ${it.severity.toUpperCase()} #${it.id} \`${it.code}\` ${it.message}${it.file ? ` (${it.file}${it.line ? `:${it.line}` : ""})` : ""}`);
    }
    writeText(path.join(paths.tasksDir, `${slug}-${ctx.opts.command}-${cat}.md`), lines.join("\n"), ctx);
  }
}

// ============================================================================
// Main
// ============================================================================
async function main() {
  const opts = parseCli(process.argv);
  if (opts.help) { printHelp(); process.exit(0); }
  if (opts.version) { console.log(`${TOOL_NAME} v${TOOL_VERSION}`); process.exit(0); }

  const ctx = {
    opts,
    commands: {},
    actions: [],
    fixesApplied: 0,
    tasksFile: null,
    bannerShown: false,
  };

  const paths = resolvePaths(opts);
  const rootOut = {
    tool: TOOL_NAME,
    version: TOOL_VERSION,
    command: opts.command,
    project: {
      root: paths.root,
      storylineDir: paths.storylineDir,
      numbersDir: paths.numbersDir,
      charactersDir: paths.charactersDir,
      tasksDir: paths.tasksDir,
      corePath: paths.corePath,
    },
    banner: AI_WAIT_BANNER,
    issues: ISSUES,
    commands: ctx.commands,
    actions: ctx.actions,
    fixesApplied: 0,
    tasksFile: null,
  };
  if (opts.datasource) rootOut.datasource = opts.datasource;
  ctx.tasksDirForReport = paths.tasksDir;
  ctx.paths = paths;

  if (!opts.json) {
    console.log(`\n⚠️  ${AI_WAIT_BANNER}\n`);
    console.log(`🔍 Analisi in corso: ${opts.command.toUpperCase()} su ${paths.root}\n`);
  }

  if (!opts.noAi) {
    // Bootstrap CLI providers (migliora i provider disponibili, se configurato)
    try {
      await bootstrapCliProvidersFromConfig(null, { force: false });
    } catch { /* non critico */ }
  }

  const seq = opts.command === "all" ? ["status", "plot", "lint", "coherence"] : [opts.command];
  for (const sub of seq) {
    if (sub === "status") analyzeStatus(paths, ctx);
    else if (sub === "plot") await analyzePlot(paths, ctx);
    else if (sub === "lint") analyzeLint(paths, ctx);
    else if (sub === "coherence") analyzeCoherence(paths, ctx);
  }

  saveTasks(paths, ctx);

  rootOut.issues = ISSUES;
  rootOut.fixesApplied = ctx.fixesApplied;
  rootOut.tasksFile = ctx.tasksFile;

  if (opts.json) {
    console.log(JSON.stringify(rootOut, (k, v) => typeof v === "function" ? undefined : v, 2));
    process.exit(ISSUES.some(i => i.severity === "error") ? 1 : 0);
  }

  printReport(opts, ctx);

  const anyError = ISSUES.some(i => i.severity === "error");
  process.exit(anyError ? 1 : 0);
}

main().catch((e) => {
  console.error("FATAL:", e?.message || String(e));
  console.error(e?.stack || "");
  process.exit(1);
});
