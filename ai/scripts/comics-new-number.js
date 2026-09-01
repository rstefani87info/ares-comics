#!/usr/bin/env node
/**
 * ares-comics-new-number - CLI per aggiungere un NUOVO numero a un progetto comics esistente.
 *
 * Usage:
 *   ares-comics-new-number [PROJECT_PATH] [opzioni]
 */

import path from "node:path";
import { fileURLToPath } from "node:url";
import { fileExists, createDirectory, getFileContent, setFileContentSync, getFiles } from "@ares/files";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SELF_PACKAGE_JSON = path.resolve(__dirname, "..", "..", "package.json");

let PKG_VERSION = "1.0.0";
try {
    const pkg = JSON.parse(fs.readFileSync(SELF_PACKAGE_JSON, "utf8"));
    if (pkg.version) PKG_VERSION = pkg.version;
} catch { /* default */ }

function printHelp() {
    console.log(
`ares-comics-new-number v${PKG_VERSION} - aggiungi un nuovo numero a un progetto @ares/comics

USO:
  ares-comics-new-number [PROJECT_PATH] [opzioni]

OPZIONI:
  --number <id>            ID numero (4 cifre, default: auto +1 dopo ultimo esistente)
  --pages <n>              Pagine del nuovo numero (default: 4)
  --panels <n>             Panel per pagina (default: 3)
  --force, -f              Sovrascrivi se il numero esiste gia'
  --dry-run                Simula senza modifiche
  --json                   Output JSON strutturato
  --datasource <name>      Annotazione datasource
  --help, -h               Aiuto
  --version, -v            Versione

ESEMPI:
  ares-comics-new-number .
  ares-comics-new-number ./il-mio-fumetto --number 0002 --pages 8 --json
`);
}

function parseCli(argv) {
    const args = argv.slice(2);
    const opts = {
        path: null,
        number: null,
        pages: 4,
        panels: 3,
        force: false,
        dryRun: false,
        json: false,
        datasource: null,
        help: false,
        version: false
    };
    for (let i = 0; i < args.length; i++) {
        const a = args[i];
        switch (a) {
            case "--number":
                opts.number = String(args[++i]).padStart(4, "0");
                break;
            case "--pages":
                opts.pages = Math.max(1, parseInt(args[++i], 10) || 4);
                break;
            case "--panels":
                opts.panels = Math.max(1, parseInt(args[++i], 10) || 3);
                break;
            case "--force":
            case "-f":
                opts.force = true;
                break;
            case "--dry-run":
                opts.dryRun = true;
                break;
            case "--json":
                opts.json = true;
                break;
            case "--datasource": {
                const eq = a.indexOf("=");
                opts.datasource = eq >= 0 ? a.substring(eq + 1) : args[++i];
                break;
            }
            case "--help":
            case "-h":
                opts.help = true;
                break;
            case "--version":
            case "-v":
                opts.version = true;
                break;
            default:
                if (a.startsWith("--datasource=")) {
                    opts.datasource = a.substring("--datasource=".length);
                } else if (!a.startsWith("-")) {
                    opts.path = a;
                }
        }
    }
    return opts;
}

const CLI_OPTS = parseCli(process.argv);
if (CLI_OPTS.help) { printHelp(); process.exit(0); }
if (CLI_OPTS.version) { console.log("ares-comics-new-number v" + PKG_VERSION); process.exit(0); }

const JSON_OUTPUT = CLI_OPTS.json;
const logsBuffer = [];
const originalLog = console.log.bind(console);
console.log = function (...xs) {
    logsBuffer.push(["log", ...xs.map(x => typeof x === "string" ? x : String(x))]);
    if (!JSON_OUTPUT) originalLog(...xs);
};

const actions = [];
function addAction(kind, target, ok, note) {
    actions.push({ kind, target, ok: !!ok, note: note || "" });
    const prefix = CLI_OPTS.dryRun ? "[dry]" : "";
    const icon = ok ? "✓" : (CLI_OPTS.dryRun ? "○" : "✗");
    console.log(`${prefix} ${icon} ${kind.padEnd(12)} ${target}${note ? " (" + note + ")" : ""}`);
}

function exists(p) {
    try { return fileExists(p); } catch { return false; }
}
function ensureDir(p) {
    if (exists(p)) return true;
    if (CLI_OPTS.dryRun) { addAction("mkdir", p, false, "dry-run"); return false; }
    try { createDirectory(p, true); addAction("mkdir", p, true); return true; }
    catch (e) { addAction("mkdir", p, false, String(e && e.message || e)); return false; }
}
function writeFile(target, content) {
    if (exists(target) && !CLI_OPTS.force) { addAction("write", target, false, "esiste"); return false; }
    if (CLI_OPTS.dryRun) { addAction("write", target, false, "dry-run"); return false; }
    try { ensureDir(path.dirname(target)); setFileContentSync(target, content, "utf8"); addAction("write", target, true); return true; }
    catch (e) { addAction("write", target, false, String(e && e.message || e)); return false; }
}
function gitKeep(targetDir) { if (exists(path.join(targetDir, ".gitkeep"))) return; writeFile(path.join(targetDir, ".gitkeep"), ""); }

function padP(n) { return String(n).padStart(5, "0"); }
function padPanel(n) { return String(n).padStart(2, "0"); }

function nextNumberId(projectPath) {
    const numbersDir = path.join(projectPath, "numbers");
    if (!exists(numbersDir)) return "0001";
    let max = 0;
    try {
        const entries = getFiles(numbersDir, /.*/, "d", false);
        for (const entryPath of entries) {
            const entryName = path.basename(entryPath);
            if (/^\d+$/.test(entryName)) {
                const n = parseInt(entryName, 10);
                if (n > max) max = n;
            }
        }
    } catch {}
    try {
        const idx = path.join(numbersDir, "index.json");
        if (exists(idx)) {
            const data = JSON.parse(getFileContent(idx, "utf8"));
            if (Array.isArray(data.numbers)) {
                for (const s of data.numbers) {
                    const n = parseInt(String(s), 10);
                    if (n > max) max = n;
                }
            }
        }
    } catch {}
    return String(max + 1).padStart(4, "0");
}

function titleFromIndexJson(projectPath) {
    try {
        const p = path.join(projectPath, "index.json");
        if (exists(p)) {
            const d = JSON.parse(getFileContent(p, "utf8"));
            return d.name || d.title || "Comics";
        }
    } catch {}
    return "Comics";
}

function tplNumberIndex(title, numberId) {
    return JSON.stringify({
        id: numberId,
        number: parseInt(numberId, 10),
        title: title + " - #" + numberId,
        logo: "logo.svg",
        cover: "cover.svg",
        logoAsset: { src: "logo.svg", style: { width: "180px" } },
        coverAsset: { src: "cover.svg", style: { width: "100%" } },
        style: { width: "100%", height: "100vh" }
    }, null, 2) + "\n";
}

function tplPageIndex(ctx, pageNum) {
    const scenes = [];
    for (let i = 1; i <= ctx.panels; i++) {
        scenes.push({
            id: "scene-" + padPanel(i),
            layout: i === 1
                ? { width: "100%", height: "30vh", border: "1px solid #ddd" }
                : { width: "33.33%", height: "30vh", border: "1px solid #ddd" },
            image: `images/panel-${padPanel(i)}.svg`,
            caption: { text: `Pagina ${pageNum} Pannello ${i}`, style: { fontSize: "14px" } },
            dialogues: []
        });
    }
    return JSON.stringify({ layout: { width: "100%" }, scenes }, null, 2) + "\n";
}

function tplDialogs(ctx, page, char) {
    return JSON.stringify({
        captions: [{ scene: 0, text: `Numero ${ctx.numberId} - Pagina ${page}` }],
        dialogues: char ? [{ scene: 1, text: `${char}: "..."` }] : []
    }, null, 2) + "\n";
}

function listCharacters(projectPath) {
    const idx = path.join(projectPath, "characters", "index.json");
    try {
        if (exists(idx)) {
            const d = JSON.parse(getFileContent(idx, "utf8"));
            if (Array.isArray(d.characters)) return d.characters;
            if (d.entities && typeof d.entities === "object") return Object.keys(d.entities);
        }
    } catch {}
    return [];
}

async function main() {
    const projectPath = path.resolve(CLI_OPTS.path || process.cwd());
    const numberId = CLI_OPTS.number || nextNumberId(projectPath);
    const title = titleFromIndexJson(projectPath);
    const pages = CLI_OPTS.pages;
    const panels = CLI_OPTS.panels;
    const characters = listCharacters(projectPath);
    const firstChar = characters[0] || null;

    console.log("------------------------------------------------------------");
    console.log(" ares-comics-new-number");
    console.log("------------------------------------------------------------");
    console.log(`  progetto: ${projectPath}`);
    console.log(`  numero:   ${numberId}`);
    console.log(`  pagine:   ${pages} (panels: ${panels})`);
    console.log("");

    const numberDir = path.join(projectPath, "numbers", numberId);
    ensureDir(numberDir);
    writeFile(path.join(numberDir, "index.json"), tplNumberIndex(title, numberId));
    writeFile(
        path.join(numberDir, "logo.svg"),
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 120"><rect width="100%" height="100%" fill="#2b2b2b"/><text x="50%" y="55%" dominant-baseline="middle" text-anchor="middle" fill="#fff" font-size="42" font-family="Arial">${title} #${numberId}</text></svg>\n`
    );
    writeFile(
        path.join(numberDir, "cover.svg"),
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 1600"><rect width="100%" height="100%" fill="#336"/><text x="50%" y="30%" dominant-baseline="middle" text-anchor="middle" fill="#fff" font-size="90" font-family="Arial">${title}</text><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="#ffe082" font-size="180" font-family="Arial Black">#${numberId}</text><text x="50%" y="70%" dominant-baseline="middle" text-anchor="middle" fill="#ccc" font-size="36" font-family="Arial">Cover placeholder</text></svg>\n`
    );

    for (let page = 1; page <= pages; page++) {
        const pageDir = path.join(numberDir, padP(page));
        ensureDir(pageDir);
        writeFile(path.join(pageDir, "index.json"), tplPageIndex({ panels }, page));
        writeFile(path.join(pageDir, "dialogs.json"), tplDialogs({ numberId }, page, firstChar));
        const imgDir = path.join(pageDir, "images");
        ensureDir(imgDir);
        for (let p = 1; p <= panels; p++) {
            writeFile(
                path.join(imgDir, `panel-${padPanel(p)}.svg`),
                `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600"><rect width="100%" height="100%" fill="#fafafa" stroke="#333" stroke-width="4"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="#555" font-size="36" font-family="Arial">#${numberId} Pagina ${page} / Panel ${p}</text></svg>\n`
            );
        }
        gitKeep(imgDir);
    }

    // aggiorno numbers/index.json
    const numbersIndexPath = path.join(projectPath, "numbers", "index.json");
    try {
        let data = { numbers: [] };
        if (exists(numbersIndexPath)) {
            data = JSON.parse(getFileContent(numbersIndexPath, "utf8"));
        }
        if (!Array.isArray(data.numbers)) data.numbers = [];
        if (!data.numbers.includes(numberId)) data.numbers.push(numberId);
        data.numbers.sort();
        writeFile(numbersIndexPath, JSON.stringify(data, null, 2) + "\n");
    } catch (e) {
        addAction("numbers-index", numbersIndexPath, false, String(e && e.message || e));
    }

    // Aggiungo anche una bozza storyline-md per il nuovo numero
    const storylineDir = path.join(projectPath, "storyline-md");
    if (exists(storylineDir)) {
        const file = path.join(storylineDir, `#${numberId} ${title}.md`);
        writeFile(file,
            `# #${numberId} - ${title}\n\n## Sinossi numero ${numberId}\n\n...\n\n## Scene (${pages} pagine × ${panels} panels)\n\n- Pagina 1: ...\n`
        );
    }

    console.log("");
    console.log(`Creato numero ${numberId} (${pages} pagine × ${panels} panels)`);
    console.log("  Comandi suggeriti:");
    console.log(`    yarn validate   (convalida numero ${numberId})`);
    console.log(`    yarn build      (renderizza numero ${numberId} in HTML)`);

    if (JSON_OUTPUT) {
        originalLog(JSON.stringify({
            tool: "ares-comics-new-number",
            version: PKG_VERSION,
            opts: CLI_OPTS,
            result: { projectPath, numberId, pages, panels, characters },
            actions
        }, null, 2));
    }
}

main().catch(error => {
    console.error("Error:", error);
    process.exitCode = 1;
});
