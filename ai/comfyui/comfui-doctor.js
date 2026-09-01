#!/usr/bin/env node
/**
 * ComfyUI Integration Diagnostic & Auto-Repair
 *
 * Usage:
 *   comfui-doctor                            # diagnostica + ripara automaticamente
 *   comfui-doctor --dry-run                  # sola diagnostica, nessuna modifica
 *   comfui-doctor --no-server                # non avviare ComfyUI se e' spento
 *   comfui-doctor --json                     # output JSON strutturato
 *   comfui-doctor "C:\\path\\ComfyUI"        # custom path ComfyUI
 */

import path from "path";
import http from "http";
import https from "https";
import net from "net";
import { execFileSync, spawn, execSync } from "child_process";
import { fileURLToPath } from "url";
import { createDirectory, fileExists, isDirectory, getFiles, setFileContentSync, getFileContent } from "@ares/files";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const pkgJsonPath = path.resolve(__dirname, "..", "..", "package.json");
let PKG_VERSION = "1.0.0";
try {
    const pkg = JSON.parse(getFileContent(pkgJsonPath, "utf8"));
    if (pkg.version) PKG_VERSION = pkg.version;
} catch { /* keep default */ }

const DEFAULT_COMFYUI =
    "C:\\Users\\rstef\\AppData\\Local\\Comfy-Desktop\\ComfyUI-Installs\\ComfyUI\\ComfyUI";

const IP_ADAPTER_NODE = "ComfyUI_IPAdapter_plus";
const IP_ADAPTER_REPO =
    "https://github.com/cubiq/ComfyUI_IPAdapter_plus.git";

const FACEID_NODES = [
    {
        dir: "comfyui-reactor-node",
        repo: "https://github.com/Gourieff/comfyui-reactor-node.git",
        desc: "Reactor (FaceID/FaceSwap completo, opzionale)"
    },
    {
        dir: "ComfyUI_IPAdapter_plus",
        repo: null,
        desc: "IPAdapter plus (core required - gia' incluso sopra)"
    }
];

const SKIP_UNRELATED_FALLBACKS = true;

/* ============================================================
 * CLI PARSER (per comando installabile via package.json bin)
 * ============================================================ */

function printHelp() {
    console.log(
`comfui-doctor v${PKG_VERSION} - @ares/comics ComfyUI installer

USO:
  comfui-doctor [COMFYUI_PATH] [opzioni]

ARGOMENTI:
  COMFYUI_PATH             Percorso installazione ComfyUI
                           (default: ${DEFAULT_COMFYUI})

OPZIONI:
  --dry-run                Sola diagnostica, nessuna modifica
  --no-server              Non avviare ComfyUI se spento
  --json                   Output JSON strutturato (nessuna console color/noise)
  --help, -h               Mostra questo aiuto
  --version, -v            Stampa versione

ESEMPI:
  comfui-doctor
  comfui-doctor --dry-run
  comfui-doctor "D:\\ComfyUI" --json --no-server
`);
}

function parseCli(argv) {
    const args = argv.slice(2);
    const opts = {
        dryRun: false,
        noServer: false,
        json: false,
        datasource: null,
        path: null,
        help: false,
        version: false
    };
    for (let i = 0; i < args.length; i++) {
        const a = args[i];
        switch (a) {
            case "--dry-run":
                opts.dryRun = true; break;
            case "--no-server":
                opts.noServer = true; break;
            case "--json":
                opts.json = true; break;
            case "--help":
            case "-h":
                opts.help = true; break;
            case "--version":
            case "-v":
                opts.version = true; break;
            default:
                if (a.startsWith("--datasource")) {
                    const eq = a.indexOf("=");
                    if (eq >= 0) {
                        opts.datasource = a.substring(eq + 1);
                    } else if (args[i + 1]) {
                        opts.datasource = args[++i];
                    }
                } else if (!a.startsWith("-")) {
                    opts.path = a;
                }
        }
    }
    return opts;
}

const CLI_OPTS = parseCli(process.argv);

if (CLI_OPTS.help) { printHelp(); process.exit(0); }
if (CLI_OPTS.version) { console.log("comfui-doctor v" + PKG_VERSION); process.exit(0); }

const DRY_RUN = CLI_OPTS.dryRun;
const NO_SERVER = CLI_OPTS.noServer;
const JSON_OUTPUT = CLI_OPTS.json;
const DATASOURCE = CLI_OPTS.datasource;
const FIX_MODE = true;

const comfyuiPath = path.resolve(CLI_OPTS.path || DEFAULT_COMFYUI);

const results = [];
const repairs = [];

/* ============================================================
 * SILENZIA OUTPUT TESTUALE SE --json
 * ============================================================ */

const originalConsoleLog = console.log.bind(console);
const originalConsoleError = console.error.bind(console);
const logsBuffer = [];
console.log = function (...args) {
    logsBuffer.push(["log", ...args.map(a => typeof a === "string" ? a : String(a))]);
    if (!JSON_OUTPUT) originalConsoleLog(...args);
};
console.error = function (...args) {
    logsBuffer.push(["err", ...args.map(a => typeof a === "string" ? a : String(a))]);
    if (!JSON_OUTPUT) originalConsoleError(...args);
};
function flushJsonAndExit(exitCode) {
    if (!JSON_OUTPUT) { process.exit(exitCode); return; }
    const obj = {
        tool: "comfui-doctor",
        version: PKG_VERSION,
        comfyuiPath,
        datasource: DATASOURCE,
        opts: {
            dryRun: DRY_RUN,
            noServer: NO_SERVER,
            fixMode: FIX_MODE
        },
        results,
        repairs,
        status: lastComputedStatus || "UNKNOWN",
        logs: logsBuffer.map(x => x.join(" ")),
        requiredMatrix: REQUIRED_FOR_COMICS ? Object.entries(REQUIRED_FOR_COMICS).map(([id, m]) => {
            const r = results.find(x => x.id === id);
            return { id, label: m.label, required: !!m.req, status: r ? r.status : "UNKNOWN", details: r ? r.details : "" };
        }) : []
    };
    originalConsoleLog(JSON.stringify(obj, null, 2));
    process.exit(exitCode);
}

let lastComputedStatus = null;
let REQUIRED_FOR_COMICS = null;

/* ============================================================
 * UTILITY: REPORT & REPAIR HELPERS
 * ============================================================ */

function add(id, label, status, details) {
    results.push({ id, label, status, details });
}

function addRepair(action, details, ok, note) {
    repairs.push({ action, details, ok: !!ok, note: note || "" });
    console.log(
        `  [${ok ? "FIXED" : DRY_RUN ? "SKIP" : "FAILED"}] ${action}${
            details ? " - " + details : ""
        }${note ? " (" + note + ")" : ""}`
    );
}

function exists(p) {
    try { return fileExists(p); } catch { return false; }
}

function isDirectory(p) {
    try { return isDirectory(p); } catch { return false; }
}

function ensureDir(dir) {
    if (exists(dir)) return true;
    if (DRY_RUN) {
        addRepair("mkdir", dir, false, "dry-run");
        return false;
    }
    try {
        createDirectory(dir, true);
        addRepair("mkdir", dir, true);
        return true;
    } catch (e) {
        addRepair("mkdir", dir, false, String(e && e.message || e));
        return false;
    }
}

function findFiles(root, predicate, maxDepth = 5, currentDepth = 0) {
    if (!exists(root) || currentDepth > maxDepth) return [];
    let entries;
    try {
        entries = getFiles(root, /.*/, "*", true);
    } catch {
        return [];
    }
    const found = [];
    for (const entry of entries) {
        const full = entry.path || entry;
        if (entry.isFile && predicate(entry.name, full)) {
            found.push(full);
        }
        if (entry.isDirectory && currentDepth < maxDepth) {
            found.push(
                ...findFiles(full, predicate, maxDepth, currentDepth + 1)
            );
        }
    }
    return found;
}

/* ============================================================
 * PYTHON / PIP / GIT HELPERS
 * ============================================================ */

function findPythonExecutable() {
    const candidates = [
        path.join(comfyuiPath, ".venv", "Scripts", "python.exe"),
        path.join(comfyuiPath, "venv", "Scripts", "python.exe"),
        path.join(comfyuiPath, "python_embeded", "python.exe"),
        path.join(comfyuiPath, "python_embedded", "python.exe"),
        "python",
        "py"
    ];
    for (const p of candidates) {
        if (p !== "python" && p !== "py" && !exists(p)) continue;
        try {
            const out = execFileSync(p, ["--version"], {
                encoding: "utf8",
                windowsHide: true,
                stdio: ["ignore", "pipe", "ignore"]
            }).trim();
            if (/Python\s+\d+/.test(out)) return p;
        } catch { /* continue */ }
    }
    return null;
}

function pipInstall(pythonExe, packages, opts) {
    if (!pythonExe) {
        addRepair("pip", packages.join(","), false, "python not found");
        return false;
    }
    if (DRY_RUN) {
        addRepair("pip", packages.join(","), false, "dry-run");
        return false;
    }
    try {
        const args = ["-m", "pip", "install", "--upgrade", ...packages];
        if (opts && opts.indexUrl) {
            args.push("--index-url", opts.indexUrl);
        }
        execFileSync(pythonExe, args, {
            encoding: "utf8",
            windowsHide: true,
            stdio: ["ignore", "pipe", "pipe"],
            timeout: 10 * 60 * 1000
        });
        addRepair("pip", packages.join(","), true);
        return true;
    } catch (e) {
        addRepair(
            "pip",
            packages.join(","),
            false,
            String((e && e.stderr) || (e && e.message) || e)
                .split("\n")
                .slice(-2)
                .join(" | ")
        );
        return false;
    }
}

function gitClone(repoUrl, targetDir, opts) {
    const urls = Array.isArray(repoUrl) ? repoUrl : [repoUrl];
    if (exists(targetDir)) {
        return true;
    }
    for (let i = 0; i < urls.length; i++) {
        const url = urls[i];
        if (!url) continue;
        if (DRY_RUN) {
            addRepair("git-clone", url, false, "dry-run");
            if (i === urls.length - 1) return false;
            continue;
        }
        try {
            execSync(
                `git clone --depth 1 "${url}" "${targetDir}"`,
                {
                    encoding: "utf8",
                    windowsHide: true,
                    stdio: ["ignore", "pipe", "pipe"],
                    timeout: 10 * 60 * 1000
                }
            );
            addRepair("git-clone", url + " -> " + targetDir, true);
            return true;
        } catch (e) {
            const errMsg = String((e && e.stderr) || (e && e.message) || e)
                .split("\n")
                .slice(-2)
                .join(" | ");
            if (i === urls.length - 1) {
                if (opts && opts.silentOnFail) {
                    return false;
                }
                addRepair("git-clone", url, false, errMsg);
                return false;
            } else {
                addRepair("git-clone-skip", url, false, errMsg + " - provo il prossimo URL");
            }
        }
    }
    return false;
}

async function gitRemoteExists(url) {
    if (!url || !url.startsWith("http")) return false;
    if (DRY_RUN) return true;
    try {
        const r = await httpGet(url.replace(/\.git$/, ""), 3500);
        return r.ok;
    } catch {
        return false;
    }
}

function runPythonInEnv(pythonExe, args, workdir) {
    try {
        return execFileSync(pythonExe, args, {
            cwd: workdir || comfyuiPath,
            encoding: "utf8",
            windowsHide: true,
            stdio: ["ignore", "pipe", "ignore"]
        }).trim();
    } catch {
        return null;
    }
}

function checkPythonPackage(packageName) {
    const pythonCandidates = [
        path.join(comfyuiPath, ".venv", "Scripts", "python.exe"),
        path.join(comfyuiPath, "venv", "Scripts", "python.exe"),
        path.join(comfyuiPath, "python_embeded", "python.exe"),
        path.join(comfyuiPath, "python_embedded", "python.exe"),
        "python",
        "py"
    ];
    for (const python of pythonCandidates) {
        if (
            python !== "python" &&
            python !== "py" &&
            !exists(python)
        ) {
            continue;
        }
        try {
            const output = execFileSync(
                python,
                ["-c", `import ${packageName}; print("OK")`],
                { encoding: "utf8", windowsHide: true }
            ).trim();
            if (output === "OK") return python;
        } catch { /* continue */ }
    }
    return null;
}

/* ============================================================
 * HTTP / DOWNLOAD HELPERS
 * ============================================================ */

function httpGet(url, timeout = 2500) {
    return new Promise(resolve => {
        const lib = url.startsWith("https:") ? https : http;
        const req = lib.get(url, { timeout, followRedirect: true }, res => {
            let data = "";
            res.on("data", chunk => { data += chunk; });
            res.on("end", () => {
                resolve({
                    ok: res.statusCode >= 200 && res.statusCode < 500,
                    statusCode: res.statusCode,
                    body: data
                });
            });
        });
        req.setTimeout(timeout, () => {
            req.destroy();
            resolve({ ok: false, timeout: true });
        });
        req.on("error", () => resolve({ ok: false }));
    });
}

function tcpPortCheck(host, port, timeout = 1000) {
    return new Promise(resolve => {
        const sock = new net.Socket();
        let done = false;
        const finish = ok => {
            if (done) return;
            done = true;
            try { sock.destroy(); } catch {}
            resolve(ok);
        };
        sock.setTimeout(timeout);
        sock.on("connect", () => finish(true));
        sock.on("timeout", () => finish(false));
        sock.on("error", () => finish(false));
        sock.on("close", () => finish(false));
        try {
            sock.connect(port, host);
        } catch {
            finish(false);
        }
    });
}

async function comfyHealthCheck(host = "127.0.0.1", port = 8188, timeout = 1500) {
    const endpoints = [
        `http://${host}:${port}/system_stats`,
        `http://${host}:${port}/`,
        `http://${host}:${port}/queue`,
        `http://${host}:${port}/object_info`
    ];
    const tcpOk = await tcpPortCheck(host, port, timeout);
    if (!tcpOk) return { ok: false, reason: "tcp-port-closed" };
    for (const ep of endpoints) {
        const r = await httpGet(ep, timeout);
        if (r.ok) return { ok: true, endpoint: ep, statusCode: r.statusCode };
    }
    return { ok: false, reason: "http-endpoints-failed", tcp: true };
}

function downloadFile(url, dest) {
    return new Promise(resolve => {
        if (exists(dest)) {
            addRepair("download-skip", dest, true, "already exists");
            resolve(true);
            return;
        }
        if (DRY_RUN) {
            addRepair("download", url + " -> " + dest, false, "dry-run");
            resolve(false);
            return;
        }
        ensureDir(path.dirname(dest));
        const lib = url.startsWith("https:") ? https : http;
        const file = createWriteStreamEx(dest);
        const req = lib.get(url, { followRedirect: true }, res => {
            if (
                res.statusCode &&
                res.statusCode >= 300 &&
                res.statusCode < 400 &&
                res.headers.location
            ) {
                file.close();
                try { removeFile(dest); } catch {}
                downloadFile(res.headers.location, dest).then(resolve);
                return;
            }
            if (!res.statusCode || res.statusCode >= 400) {
                file.close();
                try { removeFile(dest); } catch {}
                addRepair(
                    "download",
                    url,
                    false,
                    "HTTP " + (res.statusCode || "error")
                );
                resolve(false);
                return;
            }
            res.pipe(file);
            file.on("finish", () => {
                file.close();
                addRepair("download", url + " -> " + dest, true);
                resolve(true);
            });
        });
        req.on("error", err => {
            file.close();
            try { removeFile(dest); } catch {}
            addRepair(
                "download",
                url,
                false,
                String(err && err.message || err)
            );
            resolve(false);
        });
        req.setTimeout(5 * 60 * 1000, () => {
            req.destroy();
            file.close();
            try { removeFile(dest); } catch {}
            addRepair("download", url, false, "timeout");
            resolve(false);
        });
    });
}

/* ============================================================
 * COMFYUI SERVER START
 * ============================================================ */

async function startComfyUIServer() {
    if (NO_SERVER || DRY_RUN) {
        addRepair("start-server", "", false, DRY_RUN ? "dry-run" : "--no-server");
        return false;
    }

    const mainPy = path.join(comfyuiPath, "main.py");
    const pythonExe = findPythonExecutable();

    if (!exists(mainPy) || !pythonExe) {
        addRepair(
            "start-server",
            "",
            false,
            !pythonExe ? "python not found" : "main.py missing"
        );
        return false;
    }

    const alreadyUp = await comfyHealthCheck("127.0.0.1", 8188, 1500);
    if (alreadyUp.ok) {
        addRepair("start-server", "", true, "gia' attivo (" + alreadyUp.endpoint + ")");
        return true;
    }

    console.log("  -> Avvio ComfyUI in background...");
    try {
        const logFile = path.join(comfyuiPath, "comfui-doctor-launch.log");
        // Create log file if it doesn't exist
        if (!exists(logFile)) {
            setFileContentSync(logFile, "");
        }
        const child = spawn(pythonExe, [mainPy, "--listen", "127.0.0.1", "--port", "8188"], {
            cwd: comfyuiPath,
            windowsHide: true,
            detached: true,
            stdio: ["ignore", logFile, logFile]
        });
        child.unref();
        addRepair("start-server", "pid=" + child.pid, true, logFile);
        console.log("  -> Attesa avvio server (max 120s)...");
        for (let i = 0; i < 60; i++) {
            await new Promise(r => setTimeout(r, 2000));
            const h = await comfyHealthCheck("127.0.0.1", 8188, 2000);
            if (h.ok) {
                console.log(`  -> Server OK via ${h.endpoint} dopo ~${(i + 1) * 2}s`);
                return true;
            }
        }
        addRepair("start-server-wait", "", false, "timeout health check dopo 120s");
        return false;
    } catch (e) {
        addRepair(
            "start-server",
            "",
            false,
            String(e && e.message || e)
        );
        return false;
    }
}

/* ============================================================
 * COMMON MODEL DOWNLOAD SOURCES (HuggingFace / Civitai mirrors)
 * ============================================================ */

const MODEL_DOWNLOADS = {
    checkpoint: [
        {
            name: "Realistic_Vision_V5.1.safetensors",
            url: "https://huggingface.co/SG161222/Realistic_Vision_V5.1_noVAE/resolve/main/Realistic_Vision_V5.1.safetensors",
            note: "SD 1.5 realistico (~7GB)"
        },
        {
            name: "v1-5-pruned-emaonly.safetensors",
            url: "https://huggingface.co/runwayml/stable-diffusion-v1-5/resolve/main/v1-5-pruned-emaonly.safetensors",
            note: "SD 1.5 ufficiale Stable AI (~4GB, piu' leggero)"
        },
        {
            name: "dreamshaper_8.safetensors",
            url: "https://huggingface.co/Lykon/DreamShaper/resolve/main/DreamShaper_8_pruned.safetensors",
            note: "DreamShaper 8, modello artistico popolare"
        }
    ],
    ipadapter: [
        {
            name: "ip-adapter-plus_sd15.safetensors",
            url: "https://huggingface.co/h94/IP-Adapter/resolve/main/models/ip-adapter-plus_sd15.safetensors"
        },
        {
            name: "ip-adapter_sd15.safetensors",
            url: "https://huggingface.co/h94/IP-Adapter/resolve/main/models/ip-adapter_sd15.safetensors"
        }
    ],
    clip_vision: [
        {
            name: "CLIP-ViT-H-14-laion2B-s32B-b79K.safetensors",
            url: "https://huggingface.co/h94/IP-Adapter/resolve/main/models/image_encoder/model.safetensors",
            rename: "CLIP-ViT-H-14-laion2B-s32B-b79K.safetensors"
        }
    ],
    faceid: [
        {
            name: "ip-adapter-faceid-plusv2_sd15.bin",
            url: "https://huggingface.co/h94/IP-Adapter-FaceID/resolve/main/ip-adapter-faceid-plusv2_sd15.bin"
        }
    ],
    faceid_lora: [
        {
            name: "FaceIDLoraV2_SD15.safetensors",
            url: "https://huggingface.co/h94/IP-Adapter-FaceID/resolve/main/ip-adapter-faceid-plusv2_sd15_lora.safetensors",
            rename: "FaceIDLoraV2_SD15.safetensors"
        }
    ]
};

/* ============================================================
 * MAIN
 * ============================================================ */

async function main() {
    console.log("");
    console.log(
        "============================================================"
    );
    console.log(
        " ComfyUI Comic Generator - Diagnostic & Auto-Install"
    );
    console.log(
        "============================================================"
    );
    console.log("");
    console.log("ComfyUI:");
    console.log(`  ${comfyuiPath}`);
    console.log(
        `  mode: ${DRY_RUN ? "dry-run (solo diagnostica)" : FIX_MODE ? "auto-fix attivo" : "sola diagnostica"}`
    );
    console.log("");

    if (FIX_MODE && !DRY_RUN) {
        console.log("-> AUTO-FIX: riparazioni automatiche abilitate.");
        console.log("   (usa --dry-run per disattivare)");
        console.log("");
    }

    /* ----------------------------------------------------------
     * ComfyUI directory
     * ---------------------------------------------------------- */
    if (isDirectory(comfyuiPath)) {
        add("comfyui", "ComfyUI", "OK", "ComfyUI directory found.");
    } else {
        add(
            "comfyui",
            "ComfyUI",
            "MISSING",
            "ComfyUI directory not found."
        );
        ensureDir(comfyuiPath);
        if (!isDirectory(comfyuiPath)) {
            console.log(
                "ATTENZIONE: Impossibile creare directory ComfyUI. Verifica permessi o percorso."
            );
        }
    }

    /* ----------------------------------------------------------
     * main.py
     * ---------------------------------------------------------- */
    const mainPy = path.join(comfyuiPath, "main.py");
    if (exists(mainPy)) {
        add("main-py", "main.py", "OK", "main.py found.");
    } else {
        add(
            "main-py",
            "main.py",
            "MISSING",
            "main.py not found (ComfyUI va installato dal launcher)."
        );
        addRepair(
            "comfyui-install",
            "main.py",
            false,
            "scarica ComfyUI da https://github.com/comfyanonymous/ComfyUI o usa il launcher desktop"
        );
    }

    /* ----------------------------------------------------------
     * custom nodes directory
     * ---------------------------------------------------------- */
    const customNodes = path.join(comfyuiPath, "custom_nodes");
    if (!isDirectory(customNodes)) {
        ensureDir(customNodes);
    }

    /* ----------------------------------------------------------
     * IP-Adapter custom node
     * ---------------------------------------------------------- */
    const ipAdapter = path.join(customNodes, IP_ADAPTER_NODE);
    if (isDirectory(ipAdapter)) {
        add(
            "ipadapter-node",
            "ComfyUI_IPAdapter_plus",
            "OK",
            `Found: ${ipAdapter}`
        );
    } else {
        const ok = gitClone(IP_ADAPTER_REPO, ipAdapter);
        add(
            "ipadapter-node",
            "ComfyUI_IPAdapter_plus",
            ok ? "OK" : "MISSING",
            ok ? `Installed via git in ${ipAdapter}` : `Not found: ${ipAdapter}`
        );
        if (ok) {
            const py = findPythonExecutable();
            const req = path.join(ipAdapter, "requirements.txt");
            if (py && exists(req)) {
                try {
                    execFileSync(py, ["-m", "pip", "install", "-r", req], {
                        cwd: ipAdapter,
                        encoding: "utf8",
                        windowsHide: true,
                        timeout: 10 * 60 * 1000
                    });
                    addRepair("pip-req", "IPAdapter requirements", true);
                } catch (e) {
                    addRepair(
                        "pip-req",
                        "IPAdapter requirements",
                        false,
                        String(e && e.message || e).slice(0, 120)
                    );
                }
            }
        }
    }

    /* ----------------------------------------------------------
     * FaceID (reactor) custom node (OPZIONALE per @ares/comics)
     *   - Reactor (Gourieff) e' utile per face-swap, ma oggi il modulo
     *     @ares/comics usa IPAdapter + InsightFace via Python.
     *   - Tentiamo il clone se il repo e' raggiungibile, altrimenti
     *     falliamo in SILENZIO (non compare in errori finali).
     * ---------------------------------------------------------- */
    const reactorMeta = FACEID_NODES.find(n => n.dir === "comfyui-reactor-node");
    const reactorNode = reactorMeta
        ? path.join(customNodes, reactorMeta.dir)
        : null;
    if (reactorNode && reactorMeta && !isDirectory(reactorNode)) {
        const url = reactorMeta.repo;
        if (!url) {
            // niente repo da provare
        } else {
            console.log(
                "  -> (opzionale) Reactor FaceID node: controllo repo " +
                url +
                "..."
            );
            const reachable = await gitRemoteExists(url);
            if (!reachable) {
                console.log(
                    "     repo non raggiungibile (403/404). Salto - il progetto " +
                    "@ares/comics non lo richiede."
                );
            } else {
                const ok = gitClone(url, reactorNode, { silentOnFail: true });
                if (ok) {
                    const py = findPythonExecutable();
                    const req = path.join(reactorNode, "requirements.txt");
                    if (py && exists(req)) {
                        try {
                            execFileSync(
                                py,
                                ["-m", "pip", "install", "-r", req],
                                {
                                    cwd: reactorNode,
                                    encoding: "utf8",
                                    windowsHide: true,
                                    timeout: 10 * 60 * 1000
                                }
                            );
                            addRepair(
                                "pip-req",
                                "Reactor requirements",
                                true
                            );
                        } catch (e) {
                            addRepair(
                                "pip-req",
                                "Reactor requirements",
                                false,
                                String(e && e.message || e).slice(0, 120)
                            );
                        }
                    }
                }
            }
        }
    }

    /* ----------------------------------------------------------
     * models directory
     * ---------------------------------------------------------- */
    const models = path.join(comfyuiPath, "models");
    if (isDirectory(models)) {
        add("models", "Models directory", "OK", "Models directory found.");
    } else {
        const ok = ensureDir(models);
        add(
            "models",
            "Models directory",
            ok ? "OK" : "MISSING",
            ok ? "Created." : "Models directory not found."
        );
    }

    /* ----------------------------------------------------------
     * checkpoints
     * ---------------------------------------------------------- */
    const checkpoints = path.join(models, "checkpoints");
    if (!isDirectory(checkpoints)) ensureDir(checkpoints);

    if (isDirectory(checkpoints)) {
        const files = findFiles(
            checkpoints,
            name => /\.(safetensors|ckpt|pt)$/i.test(name),
            2
        );
        if (files.length) {
            add(
                "checkpoint",
                "Generative checkpoint",
                "OK",
                `${files.length} checkpoint(s) found.`
            );
        } else {
            console.log(
                "  -> Nessun checkpoint trovato. Download fallback (richiede GB - salta se preferisci)..."
            );
            let downloaded = false;
            for (const m of MODEL_DOWNLOADS.checkpoint) {
                const dest = path.join(checkpoints, m.name);
                const ok = await downloadFile(m.url, dest);
                if (ok) { downloaded = true; break; }
            }
            add(
                "checkpoint",
                "Generative checkpoint",
                downloaded ? "OK" : "MISSING",
                downloaded
                    ? "Checkpoint scaricato."
                    : "Nessun checkout. Copia manuale un .safetensors in models/checkpoints"
            );
        }
    } else {
        add(
            "checkpoint",
            "Generative checkpoint",
            "MISSING",
            "models/checkpoints not found."
        );
    }

    /* ----------------------------------------------------------
     * IP Adapter models
     * ---------------------------------------------------------- */
    const ipModelsDir = path.join(models, "ipadapter");
    if (!isDirectory(ipModelsDir)) ensureDir(ipModelsDir);

    let ipFiles = isDirectory(ipModelsDir)
        ? findFiles(
            ipModelsDir,
            name =>
                /ip.?adapter/i.test(name) &&
                /\.(safetensors|bin|pt)$/i.test(name),
            3
        )
        : [];

    if (ipFiles.length) {
        add(
            "ipadapter-model",
            "IP-Adapter model",
            "OK",
            ipFiles.map(x => path.basename(x)).join(", ")
        );
    } else {
        console.log("  -> Download modelli IP-Adapter...");
        let count = 0;
        for (const m of MODEL_DOWNLOADS.ipadapter) {
            const dest = path.join(ipModelsDir, m.name);
            if (await downloadFile(m.url, dest)) count++;
        }
        ipFiles = findFiles(
            ipModelsDir,
            name =>
                /ip.?adapter/i.test(name) &&
                /\.(safetensors|bin|pt)$/i.test(name),
            3
        );
        add(
            "ipadapter-model",
            "IP-Adapter model",
            ipFiles.length ? "OK" : "MISSING",
            ipFiles.length
                ? ipFiles.map(x => path.basename(x)).join(", ")
                : "No IP-Adapter models found."
        );
    }

    /* ----------------------------------------------------------
     * CLIP Vision
     * ---------------------------------------------------------- */
    const clipVision = path.join(models, "clip_vision");
    if (!isDirectory(clipVision)) ensureDir(clipVision);

    let clipFiles = isDirectory(clipVision)
        ? findFiles(
            clipVision,
            name => /\.(safetensors|bin|pt)$/i.test(name),
            3
        )
        : [];

    if (clipFiles.length) {
        add(
            "clip-vision",
            "CLIP Vision",
            "OK",
            `${clipFiles.length} model(s) found.`
        );
    } else {
        console.log("  -> Download CLIP Vision encoder...");
        for (const m of MODEL_DOWNLOADS.clip_vision) {
            const dest = path.join(clipVision, m.rename || m.name);
            await downloadFile(m.url, dest);
        }
        clipFiles = findFiles(
            clipVision,
            name => /\.(safetensors|bin|pt)$/i.test(name),
            3
        );
        add(
            "clip-vision",
            "CLIP Vision",
            clipFiles.length ? "OK" : "WARNING",
            clipFiles.length
                ? `${clipFiles.length} model(s) found.`
                : "CLIP Vision non disponibile."
        );
    }

    /* ----------------------------------------------------------
     * FaceID model
     * ---------------------------------------------------------- */
    let faceIdModels = findFiles(
        models,
        name =>
            /face.?id/i.test(name) &&
            /\.(safetensors|bin|pt|onnx)$/i.test(name),
        6
    );
    if (faceIdModels.length) {
        add(
            "faceid-model",
            "FaceID model",
            "OK",
            faceIdModels
                .map(x => path.relative(comfyuiPath, x))
                .join(", ")
        );
    } else {
        console.log("  -> Download FaceID model (opzionale)...");
        for (const m of MODEL_DOWNLOADS.faceid) {
            const dest = path.join(ipModelsDir, m.name);
            await downloadFile(m.url, dest);
        }
        faceIdModels = findFiles(
            models,
            name =>
                /face.?id/i.test(name) &&
                /\.(safetensors|bin|pt|onnx)$/i.test(name),
            6
        );
        add(
            "faceid-model",
            "FaceID model",
            faceIdModels.length ? "OK" : "MISSING",
            faceIdModels.length
                ? faceIdModels
                      .map(x => path.relative(comfyuiPath, x))
                      .join(", ")
                : "No FaceID models found."
        );
    }

    /* ----------------------------------------------------------
     * FaceID LoRA
     * ---------------------------------------------------------- */
    const loras = path.join(models, "loras");
    if (!isDirectory(loras)) ensureDir(loras);

    let faceIdLoras = isDirectory(loras)
        ? findFiles(
            loras,
            name =>
                /face.?id/i.test(name) &&
                /\.(safetensors|bin|pt)$/i.test(name),
            3
        )
        : [];

    if (!faceIdLoras.length && MODEL_DOWNLOADS.faceid_lora && MODEL_DOWNLOADS.faceid_lora.length) {
        console.log("  -> Download FaceID LoRA (opzionale)...");
        for (const m of MODEL_DOWNLOADS.faceid_lora) {
            const dest = path.join(loras, m.rename || m.name);
            await downloadFile(m.url, dest);
        }
        faceIdLoras = isDirectory(loras)
            ? findFiles(
                loras,
                name =>
                    /face.?id/i.test(name) &&
                    /\.(safetensors|bin|pt)$/i.test(name),
                3
            )
            : [];
    }

    add(
        "faceid-lora",
        "FaceID LoRA",
        faceIdLoras.length ? "OK" : "MISSING",
        faceIdLoras.length
            ? faceIdLoras.map(x => path.basename(x)).join(", ")
            : "No FaceID LoRAs found."
    );

    /* ----------------------------------------------------------
     * InsightFace Python package
     * ---------------------------------------------------------- */
    let insightFacePython = checkPythonPackage("insightface");
    const pyExe = findPythonExecutable();
    if (insightFacePython) {
        add(
            "insightface",
            "InsightFace",
            "OK",
            `Available via ${insightFacePython}`
        );
    } else {
        console.log("  -> pip install insightface onnxruntime-gpu...");
        const ok = pipInstall(pyExe, ["insightface", "onnxruntime"], {
            indexUrl: "https://pypi.org/simple/"
        });
        insightFacePython = ok ? (pyExe || checkPythonPackage("insightface")) : null;
        add(
            "insightface",
            "InsightFace",
            insightFacePython ? "OK" : "MISSING",
            insightFacePython
                ? `Installed via ${insightFacePython}`
                : "InsightFace not detected."
        );
    }

    /* ----------------------------------------------------------
     * ONNX Runtime
     * ---------------------------------------------------------- */
    let onnxPython = checkPythonPackage("onnxruntime");
    if (!onnxPython) {
        pipInstall(pyExe, ["onnxruntime"]);
        onnxPython = checkPythonPackage("onnxruntime");
    }
    add(
        "onnxruntime",
        "ONNX Runtime",
        onnxPython ? "OK" : "MISSING",
        onnxPython
            ? `Available via ${onnxPython}`
            : "ONNX Runtime not detected."
    );

    /* ----------------------------------------------------------
     * Workflow JSON (presence check only, we ship with module)
     * ---------------------------------------------------------- */
    const workflows = findFiles(
        path.join(__dirname, ".."),
        name => /\.json$/i.test(name),
        7
    );
    add(
        "workflows",
        "Workflow JSON",
        workflows.length ? "OK" : "MISSING",
        workflows.length
            ? `${workflows.length} JSON file(s) found in module.`
            : "No relevant JSON workflows found."
    );

    /* ----------------------------------------------------------
     * ComfyUI server check + auto start (robusto)
     * ---------------------------------------------------------- */
    const firstCheck = await comfyHealthCheck("127.0.0.1", 8188, 2000);
    let serverOk = firstCheck.ok;
    if (!serverOk) {
        console.log(
            "  -> Server non attivo (" +
            (firstCheck.reason || "health fallito") +
            "). Tentativo avvio automatico..."
        );
        const started = await startComfyUIServer();
        serverOk = started;
        if (!serverOk) {
            const last = await comfyHealthCheck("127.0.0.1", 8188, 3000);
            serverOk = last.ok;
        }
    }
    add(
        "server",
        "ComfyUI API",
        serverOk ? "OK" : "MISSING",
        serverOk
            ? "ComfyUI is responding on port 8188."
            : "ComfyUI is not responding on port 8188 (avviare manualmente o controllare il log)."
    );

    /* ============================================================
     * RESULTS SUMMARY
     * ============================================================ */
    console.log("");
    console.log(
        "------------------------------------------------------------"
    );
    console.log(" RESULTS");
    console.log(
        "------------------------------------------------------------"
    );
    console.log("");

    const icons = { OK: "✓", WARNING: "!", MISSING: "✗" };
    for (const result of results) {
        console.log(
            `${icons[result.status]} ${result.label}: ${result.status}`
        );
        console.log(`  ${result.details}`);
    }

    /* ----------------------------------------------------------
     * REPAIRS SUMMARY
     * ---------------------------------------------------------- */
    if (repairs.length) {
        console.log("");
        console.log(
            "------------------------------------------------------------"
        );
        console.log(" AZIONI ESEGUITE");
        console.log(
            "------------------------------------------------------------"
        );
        console.log("");
        let ok = 0;
        let fail = 0;
        for (const r of repairs) {
            console.log(
                `${r.ok ? "✓" : DRY_RUN ? "○" : "✗"} ${r.action}${
                    r.details ? " - " + r.details : ""
                }${r.note ? " (" + r.note + ")" : ""}`
            );
            if (r.ok) ok++; else fail++;
        }
        console.log("");
        console.log(`  ${ok} ok, ${fail} falliti/skippati`);
    }

    /* ----------------------------------------------------------
     * EVALUATION + @ares/comics REQUIRED MATRIX
     * ---------------------------------------------------------- */
    REQUIRED_FOR_COMICS = {
        "comfyui":        { req: true,  label: "Directory ComfyUI" },
        "main-py":        { req: true,  label: "main.py" },
        "ipadapter-node": { req: true,  label: "Custom node IPAdapter_plus" },
        "checkpoint":     { req: true,  label: "Un checkpoint SD in models/checkpoints" },
        "ipadapter-model":{ req: true,  label: "Almeno un modello IP-Adapter" },
        "clip-vision":    { req: true,  label: "CLIP Vision image encoder" },
        "models":         { req: true,  label: "Directory models" },
        "server":         { req: true,  label: "Server API 127.0.0.1:8188" },
        "workflows":      { req: true,  label: "Workflow JSON nel modulo" },
        "insightface":    { req: false, label: "insightface pip (solo per FaceID avanzato)" },
        "onnxruntime":    { req: false, label: "onnxruntime pip (solo per FaceID avanzato)" },
        "faceid-model":   { req: false, label: "Modello FaceID (opzionale)" },
        "faceid-lora":    { req: false, label: "LoRA FaceID (opzionale)" }
    };
    const required = Object.keys(REQUIRED_FOR_COMICS).filter(
        id => REQUIRED_FOR_COMICS[id].req
    );
    const missingRequired = required.filter(id =>
        results.some(r => r.id === id && r.status === "MISSING")
    );
    const serverMissing = results.some(
        r => r.id === "server" && r.status === "MISSING"
    );
    const clipMissing = results.some(
        r => r.id === "clip-vision" && r.status !== "OK"
    );
    const faceMissing = results.some(
        r =>
            [
                "faceid-model",
                "faceid-lora",
                "insightface",
                "onnxruntime"
            ].includes(r.id) && r.status === "MISSING"
    );

    let status;
    if (missingRequired.length) status = "INSUFFICIENT";
    else if (serverMissing || clipMissing || faceMissing) status = "SUFFICIENT";
    else status = "EXCELLENT";
    lastComputedStatus = status;

    console.log("");
    console.log(
        "------------------------------------------------------------"
    );
    console.log(` INSTALLATION STATUS: ${status}`);
    console.log(
        "------------------------------------------------------------"
    );
    console.log("");

    console.log(
        "------------------------------------------------------------"
    );
    console.log(" MATRICE @ares/comics (COSA SERVE VERAMENTE)");
    console.log(
        "------------------------------------------------------------"
    );
    console.log("");
    for (const [id, meta] of Object.entries(REQUIRED_FOR_COMICS)) {
        const r = results.find(x => x.id === id);
        const st = r ? r.status : "UNKNOWN";
        const flag = meta.req ? "REQUIRED" : "OPT";
        const ic = icons[st] || "?";
        console.log(
            ` ${flag.padEnd(8)} ${ic} ${meta.label.padEnd(44)} -> ${st}`
        );
    }
    console.log("");
    console.log(
        "Nota: i custom node 'reactor' o 'faceid-node' esterni NON sono richiesti " +
        "dal modulo @ares/comics. FaceID e' gestito via IPAdapter_plus + " +
        "pacchetti Python insightface/onnxruntime gia' verificati sopra."
    );
    console.log("");

    if (missingRequired.length) {
        console.log("MISSING CORE REQUIREMENTS:");
        for (const id of missingRequired) {
            const item = results.find(r => r.id === id);
            console.log(`  - ${item.label}: ${item.details}`);
        }
        console.log("");
    }
    if (clipMissing) {
        console.log("WARNING: CLIP Vision is incomplete.");
        console.log("Required for some IP-Adapter workflows.");
        console.log("");
    }
    if (faceMissing) {
        console.log("WARNING: FaceID components incomplete (OPZIONALI).");
        console.log("Non bloccano il flusso base IPAdapter.");
        console.log("");
    }
    if (serverMissing) {
        console.log("WARNING: Server ComfyUI non attivo.");
        console.log("Avviare manualmente o rilanciare comfui-doctor senza --no-server.");
        console.log("");
    }

    console.log("Diagnostic & repair complete.");
    console.log("");
}

main().then(() => {
    const exitCode = (lastComputedStatus === "EXCELLENT" || lastComputedStatus === "SUFFICIENT") ? 0 : 2;
    process.exitCode = exitCode;
    flushJsonAndExit(exitCode);
}).catch(error => {
    console.error("Diagnostic error:", error);
    process.exitCode = 1;
    flushJsonAndExit(1);
});
