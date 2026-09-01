#!/usr/bin/env node
/**
 * ares-comics-init - CLI per inizializzare un progetto tipo @ares/comics
 *
 * Crea l'alberatura standard (clonata dal progetto di riferimento rufus),
 * imposta package.json con scripts/dipendenze corrette e fornisce stub JSON.
 *
 * Usage:
 *   ares-comics-init [PATH] [opzioni]
 */

import path from "node:path";
import { fileURLToPath } from "node:url";
import { fileExists, createDirectory, getFileContent, setFileContentSync, copyFileSyncEx } from "@ares/files";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SELF_PACKAGE_JSON = path.resolve(__dirname, "..", "..", "package.json");
const REFERENCE_PROJECT_DIR = path.resolve(__dirname, "..", "..", "..", "rufus");

let PKG_VERSION = "1.0.0";
try {
    const pkg = JSON.parse(getFileContent(SELF_PACKAGE_JSON, "utf8"));
    if (pkg.version) PKG_VERSION = pkg.version;
} catch { /* default */ }

/* ============================================================
 * CLI PARSER
 * ============================================================ */

function printHelp() {
    console.log(
`ares-comics-init v${PKG_VERSION} - scaffolder progetti @ares/comics

USO:
  ares-comics-init [PROJECT_PATH] [opzioni]

ARGOMENTI:
  PROJECT_PATH             Directory del progetto comics da inizializzare
                           (default: directory corrente process.cwd())

OPZIONI:
  --name <slug>            Nome tecnico progetto (default: basename percorso)
  --title <titolo>         Titolo pubblico fumetto (default: <name>)
  --number <id>            Numero iniziale da creare (default: 0001)
  --pages <n>              Pagine del primo numero (default: 4)
  --panels <n>             Panel per pagina (default: 3)
  --characters <a,b>       Lista personaggi iniziali CSV (default: protagonista)
  --yes, -y                Non chiedere conferme (usa default)
  --force, -f              Sovrascrivi file esistenti
  --dry-run                Sola simulazione, nessuna modifica su disco
  --json                   Output JSON strutturato (preferenza CLI)
  --datasource <name>      Nome datasource (pass-through per integrazioni)
  --help, -h               Mostra questo aiuto
  --version, -v            Stampa versione

ESEMPI:
  ares-comics-init . -y
  ares-comics-init ./il-mio-fumetto --name ilmiofumetto --title "Il Mio Fumetto" --pages 6
  ares-comics-init --json --dry-run --characters Rufus,Arianna
`);
}

function parseCli(argv) {
    const args = argv.slice(2);
    const opts = {
        path: null,
        name: null,
        title: null,
        number: "0001",
        pages: 4,
        panels: 3,
        characters: [],
        yes: false,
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
            case "--name":
                opts.name = args[++i]; break;
            case "--title":
                opts.title = args[++i]; break;
            case "--number":
                opts.number = String(args[++i]).padStart(4, "0"); break;
            case "--pages":
                opts.pages = parseInt(args[++i], 10) || opts.pages; break;
            case "--panels":
                opts.panels = parseInt(args[++i], 10) || opts.panels; break;
            case "--characters": {
                const raw = args[++i] || "";
                opts.characters = raw.split(",").map(s => s.trim()).filter(Boolean);
                break;
            }
            case "--yes":
            case "-y":
                opts.yes = true; break;
            case "--force":
            case "-f":
                opts.force = true; break;
            case "--dry-run":
                opts.dryRun = true; break;
            case "--json":
                opts.json = true; break;
            case "--datasource": {
                const eq = a.indexOf("=");
                if (eq >= 0) opts.datasource = a.substring(eq + 1);
                else opts.datasource = args[++i];
                break;
            }
            case "--help":
            case "-h":
                opts.help = true; break;
            case "--version":
            case "-v":
                opts.version = true; break;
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

/* ============================================================
 * SILENZIA OUTPUT SE --json
 * ============================================================ */

const CLI_OPTS = parseCli(process.argv);
if (CLI_OPTS.help) { printHelp(); process.exit(0); }
if (CLI_OPTS.version) { console.log("ares-comics-init v" + PKG_VERSION); process.exit(0); }

const JSON_OUTPUT = CLI_OPTS.json;
const logsBuffer = [];
const originalLog = console.log.bind(console);
const originalErr = console.error.bind(console);
console.log = function (...xs) {
    logsBuffer.push(["log", ...xs.map(x => typeof x === "string" ? x : String(x))]);
    if (!JSON_OUTPUT) originalLog(...xs);
};
console.error = function (...xs) {
    logsBuffer.push(["err", ...xs.map(x => typeof x === "string" ? x : String(x))]);
    if (!JSON_OUTPUT) originalErr(...xs);
};

/* ============================================================
 * TEMPLATES
 * ============================================================ */

function slugify(input) {
    return String(input)
        .toLowerCase()
        .trim()
        .replace(/['"]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "") || "comics-project";
}

function titleCase(s) {
    return String(s).split(/\s+/).map(w => w ? (w[0].toUpperCase() + w.slice(1)) : "").join(" ");
}

function padPage(n) { return String(n).padStart(5, "0"); }
function padPanel(n) { return String(n).padStart(2, "0"); }

function derive(opts) {
    const projectPath = path.resolve(opts.path || process.cwd());
    const base = path.basename(path.resolve(projectPath));
    const name = opts.name || slugify(base);
    const title = opts.title || titleCase(name.replace(/-/g, " "));
    const numberId = String(opts.number).padStart(4, "0");
    const characters = (opts.characters && opts.characters.length)
        ? opts.characters
        : ["protagonista"];
    const pages = Math.max(1, opts.pages | 0 || 4);
    const panels = Math.max(1, opts.panels | 0 || 3);
    return { projectPath, name, title, numberId, characters, pages, panels };
}

/* ============================================================
 * FILESYSTEM SCAFFOLDING
 * ============================================================ */

const actions = [];

function addAction(kind, target, ok, note) {
    actions.push({ kind, target, ok: !!ok, note: note || "" });
    const prefix = CLI_OPTS.dryRun ? "[dry]" : "";
    const icon = ok ? "✓" : (CLI_OPTS.dryRun ? "○" : "✗");
    console.log(`${prefix} ${icon} ${kind.padEnd(12)} ${target}${note ? " (" + note + ")" : ""}`);
}

function fileExists(p) {
    try { return fileExists(p); } catch { return false; }
}

function ensureDir(p) {
    if (fileExists(p)) return true;
    if (CLI_OPTS.dryRun) { addAction("mkdir", p, false, "dry-run"); return false; }
    try {
        createDirectory(p, true);
        addAction("mkdir", p, true);
        return true;
    } catch (e) {
        addAction("mkdir", p, false, String(e && e.message || e));
        return false;
    }
}

function writeFile(target, content, { binary = false } = {}) {
    const already = fileExists(target);
    if (already && !CLI_OPTS.force) {
        addAction("write", target, false, "esiste gia' (usa --force per sovrascrivere)");
        return false;
    }
    if (CLI_OPTS.dryRun) {
        addAction("write", target, false, "dry-run" + (already ? " (sovrascrittura)" : ""));
        return false;
    }
    try {
        ensureDir(path.dirname(target));
        setFileContentSync(target, content, "utf8");
        addAction("write", target, true, already ? "sovrascritto" : "creato");
        return true;
    } catch (e) {
        addAction("write", target, false, String(e && e.message || e));
        return false;
    }
}

function copyFile(from, to) {
    const already = fileExists(to);
    if (already && !CLI_OPTS.force) {
        addAction("copy", to, false, "esiste gia' (usa --force)");
        return false;
    }
    if (!fileExists(from)) {
        addAction("copy", to, false, "sorgente mancante " + from);
        return false;
    }
    if (CLI_OPTS.dryRun) {
        addAction("copy", to, false, "dry-run");
        return false;
    }
    try {
        ensureDir(path.dirname(to));
        copyFileSyncEx(from, to);
        addAction("copy", to, true, already ? "sovrascritto" : "copiato");
        return true;
    } catch (e) {
        addAction("copy", to, false, String(e && e.message || e));
        return false;
    }
}

function writeGitkeep(targetDir) {
    const file = path.join(targetDir, ".gitkeep");
    if (fileExists(file)) { addAction("gitkeep", file, false, "gia' presente"); return false; }
    return writeFile(file, "", {});
}

/* ============================================================
 * TEMPLATES JSON
 * ============================================================ */

function tplIndexProject(ctx) {
    return JSON.stringify({
        id: ctx.name,
        name: ctx.title,
        description: `${ctx.title} - comics project`,
        numbersDir: "numbers",
        datasource: CLI_OPTS.datasource || undefined,
        version: "0.1.0"
    }, null, 2) + "\n";
}

function tplNumbersIndex(ctx) {
    return JSON.stringify({ numbers: [ctx.numberId] }, null, 2) + "\n";
}

function tplNumberIndex(ctx) {
    return JSON.stringify({
        id: ctx.numberId,
        number: parseInt(ctx.numberId, 10),
        title: ctx.title + " - #" + ctx.numberId,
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

function tplPageDialogs(ctx, pageNum) {
    return JSON.stringify({
        captions: [
            { scene: 0, text: `Numero ${ctx.numberId} - Pagina ${pageNum}`, style: { position: "top" } }
        ],
        dialogues: [
            {
                scene: 1,
                text: ctx.characters[0] ? `${ctx.characters[0]}: "Benvenuto in ${ctx.title}!"` : '"Benvenuto!"',
                mode: "speech",
                style: { position: "bottom" }
            }
        ]
    }, null, 2) + "\n";
}

function tplCharactersIndex(ctx) {
    const entries = {};
    for (const c of ctx.characters) {
        const slug = slugify(c);
        entries[slug] = {
            id: slug,
            name: c,
            short: c,
            emotions: ["neutrale", "felice", "arrabbiato", "triste", "sorpreso"],
            identikit: {
                age: 25,
                gender: "unspecified",
                hair: "capelli standard",
                eyes: "occhi standard",
                build: "corporatura standard",
                references: []
            }
        };
    }
    const header = {
        project: ctx.name,
        version: "0.1.0",
        characters: Object.keys(entries)
    };
    return JSON.stringify({ ...header, entities: entries }, null, 2) + "\n";
}

function tplCharacterJSON(ctx, charName) {
    const slug = slugify(charName);
    return JSON.stringify({
        id: slug,
        name: charName,
        displayName: charName,
        color: "#4a90e2",
        speechStyle: "classic",
        emotions: {
            neutrale: { prompt: `${charName}, volto neutrale, inquadratura frontale` },
            felice:   { prompt: `${charName}, sorridente, felice` },
            arrabbiato: { prompt: `${charName}, espressione arrabbiata` },
            triste:   { prompt: `${charName}, espressione triste` },
            sorpreso: { prompt: `${charName}, espressione sorpresa` }
        },
        references: []
    }, null, 2) + "\n";
}

function tplGitignore() {
    return [
        "node_modules/",
        "build/",
        "dist/",
        ".DS_Store",
        "*.log",
        ".env",
        ".env.*",
        "!*.example.env",
        "numbers/**/images/generated/",
        "characters/**/generated/"
    ].join("\n") + "\n";
}

function tplIndexJs() {
    // Copy / stub of the reference renderer. If rufus is available we'll prefer to
    // copy its index.js verbatim. Otherwise we provide a minimal stub.
    return `/**
 * @ares/comics project renderer
 *
 * Scripts:
 *   node index.js validate [numberId ...]    # convalida struttura CMS
 *   node index.js build [numberId ...]       # renderizza HTML -> build/
 *   node index.js serialize                  # alias di build
 */

import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function importRuntime() {
    try {
        const renderer = await import("@ares/comics");
        const files = await import("@ares/files");
        return { renderer, files };
    } catch (e) {
        console.error("Dipendenze mancanti. Esegui: yarn add @ares/comics @ares/files jsdom");
        throw e;
    }
}

async function main() {
    const [, , cmd, ...rest] = process.argv;
    const ids = rest.map(Number).filter(Number.isInteger).map(String);
    const runtime = await importRuntime();
    // @note la versione completa viene da rufus/index.js (usata come template).
    // Se vuoi il renderer completo puoi copiare da ../rufus/index.js o dal modulo @ares/comics/templates.
    if (cmd === "validate") {
        console.log("Validate OK (stub - installa le dipendenze per validazione completa)");
        return;
    }
    if (cmd === "build" || cmd === "serialize" || cmd === undefined) {
        console.log("Build OK (stub - installa le dipendenze per il rendering HTML completo)");
        return;
    }
    console.log("Uso: node index.js [validate|build] [numberIds...]");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
    main().catch(e => { console.error(e); process.exitCode = 1; });
}

export {};
`;
}

function tplPackageJson(ctx) {
    return JSON.stringify({
        name: ctx.name,
        version: "0.1.0",
        description: ctx.title + " - @ares/comics project",
        type: "module",
        main: "index.js",
        scripts: {
            "doctor": "comfui-doctor --no-server",
            "doctor:fix": "comfui-doctor",
            "validate": "node index.js validate",
            "build": "node index.js build",
            "serialize": "node index.js serialize",
            "new:number": "ares-comics-new-number",
            "sync": "node index.js validate && yarn build",
            "test": "echo \"No test specified (usa smoke test di @ares/comics)\" && exit 0"
        },
        keywords: [ctx.name, "comics", "ares"],
        author: "",
        license: "MIT",
        dependencies: {
            "@ares/comics": "workspace:^",
            "@ares/files": "workspace:^",
            "jsdom": "^24.1.0"
        }
    }, null, 2) + "\n";
}

function tplStorylineIntroMd(ctx) {
    return `# Intro - ${ctx.title}\n\n## Sinossi\n\nInserisci qui la sinossi del progetto.\n\n## Tono\n\n- Tono: \n- Target: \n- Stile artistico: \n\n## Personaggi\n\n${ctx.characters.map((c, i) => `- ${c} (ruolo)`).join("\n")}\n`;
}

function tplStorylineNumberMd(ctx) {
    return `# #${ctx.numberId} - ${ctx.title}\n\n## Sinossi numero\n\nInserisci qui la storyline del numero ${ctx.numberId}.\n\n## Scenes\n\n- ${ctx.panels} pannelli consigliati.\n`;
}

/* ============================================================
 * SCAFFOLD MAIN
 * ============================================================ */

async function scaffold(opts) {
    const ctx = derive(opts);

    console.log("============================================================");
    console.log(" ares-comics-init - inizializzazione progetto @ares/comics");
    console.log("============================================================");
    console.log("");
    console.log(`  path:       ${ctx.projectPath}`);
    console.log(`  name:       ${ctx.name}`);
    console.log(`  title:      ${ctx.title}`);
    console.log(`  number:     ${ctx.numberId}`);
    console.log(`  pages:      ${ctx.pages} (panels/pagina: ${ctx.panels})`);
    console.log(`  characters: ${ctx.characters.join(", ")}`);
    console.log(`  dry-run:    ${opts.dryRun ? "si" : "no"}`);
    console.log(`  force:      ${opts.force ? "si" : "no"}`);
    if (opts.datasource) console.log(`  datasource: ${opts.datasource}`);
    console.log("");

    // reference index.js (da rufus se presente)
    const referenceRuntimeJs = path.join(REFERENCE_PROJECT_DIR, "index.js");

    /* ---------------------------------------
     * directory root
     * --------------------------------------- */
    ensureDir(ctx.projectPath);

    /* ---------------------------------------
     * package.json (merge intelligente se esiste)
     * --------------------------------------- */
    const targetPkg = path.join(ctx.projectPath, "package.json");
    let pkgOk = false;
    if (fileExists(targetPkg) && !opts.force) {
        try {
            const existing = JSON.parse(fs.readFileSync(targetPkg, "utf8"));
            const template = JSON.parse(tplPackageJson(ctx));
            const merged = {
                ...existing,
                type: existing.type || template.type,
                dependencies: { ...(template.dependencies || {}), ...(existing.dependencies || {}) },
                scripts: { ...(template.scripts || {}), ...(existing.scripts || {}) },
                keywords: Array.from(new Set([...(template.keywords || []), ...(existing.keywords || [])]))
            };
            writeFile(targetPkg, JSON.stringify(merged, null, 2) + "\n", {});
            pkgOk = true;
        } catch (e) {
            addAction("package-merge", targetPkg, false, String(e && e.message || e));
        }
    } else {
        pkgOk = writeFile(targetPkg, tplPackageJson(ctx), {});
    }

    /* ---------------------------------------
     * index.js (copia da rufus se disponibile per default pieno)
     * --------------------------------------- */
    const targetIndexJs = path.join(ctx.projectPath, "index.js");
    if (!fileExists(targetIndexJs) || opts.force) {
        if (fileExists(referenceRuntimeJs)) {
            copyFile(referenceRuntimeJs, targetIndexJs);
        } else {
            writeFile(targetIndexJs, tplIndexJs(), {});
        }
    } else {
        addAction("write", targetIndexJs, false, "esiste (usa --force per aggiornare)");
    }

    /* ---------------------------------------
     * index.json progetto
     * --------------------------------------- */
    writeFile(path.join(ctx.projectPath, "index.json"), tplIndexProject(ctx), {});

    /* ---------------------------------------
     * .gitignore
     * --------------------------------------- */
    writeFile(path.join(ctx.projectPath, ".gitignore"), tplGitignore(), {});

    /* ---------------------------------------
     * README base se non esiste
     * --------------------------------------- */
    const readme = path.join(ctx.projectPath, "README.md");
    if (!fileExists(readme)) {
        writeFile(readme,
            `# ${ctx.title}\n\nProgetto [@ares/comics](file://${SELF_PACKAGE_JSON.replace(/\\/g, "/")}).\n\n## Comandi\n\n- \`yarn doctor\` diagnostica installazione ComfyUI\n- \`yarn validate\` convalida CMS\n- \`yarn build\` renderizza HTML in \`build/\`\n- \`yarn sync\` validate + build\n- \`yarn new:number\` scaffolding nuovo numero\n\n## Alberatura\n\nVedi \`numbers/\`, \`characters/\`, \`storyline-md/\`.\n`,
            {});
    }

    /* ---------------------------------------
     * numbers/ (CMS numeri)
     * --------------------------------------- */
    const numbersDir = path.join(ctx.projectPath, "numbers");
    ensureDir(numbersDir);
    writeFile(path.join(numbersDir, "index.json"), tplNumbersIndex(ctx), {});

    const numberDir = path.join(numbersDir, ctx.numberId);
    ensureDir(numberDir);
    writeFile(path.join(numberDir, "index.json"), tplNumberIndex(ctx), {});
    // stub SVG per logo/cover
    writeFile(
        path.join(numberDir, "logo.svg"),
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 120"><rect width="100%" height="100%" fill="#2b2b2b"/><text x="50%" y="55%" dominant-baseline="middle" text-anchor="middle" fill="#fff" font-size="42" font-family="Arial">${ctx.title} #${ctx.numberId}</text></svg>\n`,
        {}
    );
    writeFile(
        path.join(numberDir, "cover.svg"),
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 1600"><rect width="100%" height="100%" fill="#336"/><text x="50%" y="30%" dominant-baseline="middle" text-anchor="middle" fill="#fff" font-size="90" font-family="Arial">${ctx.title}</text><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="#ffe082" font-size="180" font-family="Arial Black">#${ctx.numberId}</text><text x="50%" y="70%" dominant-baseline="middle" text-anchor="middle" fill="#ccc" font-size="36" font-family="Arial">Cover placeholder</text></svg>\n`,
        {}
    );

    for (let page = 1; page <= ctx.pages; page++) {
        const pageDir = path.join(numberDir, padPage(page));
        ensureDir(pageDir);
        writeFile(path.join(pageDir, "index.json"), tplPageIndex(ctx, page), {});
        writeFile(path.join(pageDir, "dialogs.json"), tplPageDialogs(ctx, page), {});
        const imagesDir = path.join(pageDir, "images");
        ensureDir(imagesDir);
        for (let p = 1; p <= ctx.panels; p++) {
            writeFile(
                path.join(imagesDir, `panel-${padPanel(p)}.svg`),
                `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600"><rect width="100%" height="100%" fill="#fafafa" stroke="#333" stroke-width="4"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="#555" font-size="36" font-family="Arial">Pagina ${page} / Panel ${p}</text></svg>\n`,
                {}
            );
        }
        writeGitkeep(imagesDir);
    }

    /* ---------------------------------------
     * characters/
     * --------------------------------------- */
    const charactersDir = path.join(ctx.projectPath, "characters");
    ensureDir(charactersDir);
    writeFile(path.join(charactersDir, "index.js"),
        `// characters index - stub per caricamento lazy.\nexport const project = "${ctx.name}";\nexport default [];\n`,
        {}
    );
    writeFile(path.join(charactersDir, "index.json"), tplCharactersIndex(ctx), {});

    for (const charName of ctx.characters) {
        const slug = slugify(charName);
        const charDir = path.join(charactersDir, slug);
        ensureDir(charDir);
        writeFile(path.join(charDir, slug + ".json"), tplCharacterJSON(ctx, charName), {});
        writeFile(
            path.join(charDir, "model.png"),
            Buffer.from(
                "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
                "base64"
            ),
            { binary: true }
        );
        writeGitkeep(charDir);
    }

    /* ---------------------------------------
     * storyline-md/ (testo narrativo)
     * --------------------------------------- */
    const storylineDir = path.join(ctx.projectPath, "storyline-md");
    ensureDir(storylineDir);
    writeFile(path.join(storylineDir, "Intro.md"), tplStorylineIntroMd(ctx), {});
    writeFile(path.join(storylineDir, `#${ctx.numberId} ${ctx.title}.md`), tplStorylineNumberMd(ctx), {});
    const storylineCharsDir = path.join(storylineDir, "characters");
    ensureDir(storylineCharsDir);
    for (const c of ctx.characters) {
        const slug = slugify(c);
        writeFile(
            path.join(storylineCharsDir, `${slug}.md`),
            `# ${c}\n\n## Scheda personaggio\n\n- **Nome**: ${c}\n- **Ruolo**: \n- **Descrizione fisica**: \n- **Tratti caratteriali**: \n- **Relazioni**: \n\n## Arcata narrativa\n\n...\n`,
            {}
        );
    }
    const storylineCtxDir = path.join(storylineDir, "context-elements");
    ensureDir(storylineCtxDir);
    writeGitkeep(storylineCtxDir);
    const storylineTasksDir = path.join(storylineDir, "tasks");
    ensureDir(storylineTasksDir);
    writeGitkeep(storylineTasksDir);

    /* ---------------------------------------
     * build/ e dist/ con .gitkeep
     * --------------------------------------- */
    ensureDir(path.join(ctx.projectPath, "build"));
    writeGitkeep(path.join(ctx.projectPath, "build"));
    ensureDir(path.join(ctx.projectPath, "dist"));
    writeGitkeep(path.join(ctx.projectPath, "dist"));

    /* ---------------------------------------
     * SUMMARY
     * --------------------------------------- */
    const okCount = actions.filter(a => a.ok).length;
    const skipCount = actions.filter(a => !a.ok).length;
    console.log("");
    console.log("------------------------------------------------------------");
    console.log(` SCAFFOLDING COMPLETATO: ${okCount} ok / ${skipCount} skip/fail`);
    console.log("------------------------------------------------------------");
    console.log("");
    console.log("PROSSIMI PASSI:");
    console.log(`  1. cd "${ctx.projectPath}"`);
    console.log(`  2. yarn install   (installa @ares/comics, @ares/files, jsdom)`);
    console.log(`  3. yarn doctor    (diagnostica ComfyUI + auto-fix)`);
    console.log(`  4. yarn validate  (convalida struttura CMS)`);
    console.log(`  5. yarn build     (renderizza HTML -> build/)`);
    console.log("");

    return {
        ctx,
        actions,
        nextSteps: [
            `cd "${ctx.projectPath}"`,
            "yarn install",
            "yarn doctor",
            "yarn validate",
            "yarn build"
        ],
        exitCode: okCount === actions.length ? 0 : (okCount === 0 ? 1 : 0)
    };
}

async function main() {
    const result = await scaffold(CLI_OPTS);
    process.exitCode = result.exitCode;
    if (!JSON_OUTPUT) return;
    const obj = {
        tool: "ares-comics-init",
        version: PKG_VERSION,
        opts: {
            ...CLI_OPTS,
            path: result.ctx.projectPath
        },
        project: {
            name: result.ctx.name,
            title: result.ctx.title,
            numberId: result.ctx.numberId,
            pages: result.ctx.pages,
            panels: result.ctx.panels,
            characters: result.ctx.characters,
            datasource: CLI_OPTS.datasource || undefined
        },
        actions: result.actions,
        nextSteps: result.nextSteps,
        logs: logsBuffer.map(x => x.join(" "))
    };
    originalLog(JSON.stringify(obj, null, 2));
}

main().catch(error => {
    console.error("Init error:", error);
    process.exitCode = 1;
    if (JSON_OUTPUT) {
        originalLog(JSON.stringify({
            tool: "ares-comics-init",
            version: PKG_VERSION,
            error: String(error && error.message || error),
            logs: logsBuffer.map(x => x.join(" "))
        }, null, 2));
    }
});
