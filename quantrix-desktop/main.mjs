import { app, BrowserWindow, dialog, Menu } from "electron";
import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OLLAMA_URL = process.env.OLLAMA_URL || "http://127.0.0.1:11434";

let mainWindow = null;
let serverProcess = null;
let serverPort = null;
let currentWorkspace = resolveInitialWorkspace();

function getConfigPath() {
  return path.join(app.getPath("userData"), "config.json");
}

function loadSavedWorkspace() {
  try {
    const raw = fs.readFileSync(getConfigPath(), "utf8");
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.workspace === "string" && fs.existsSync(parsed.workspace)) {
      return path.resolve(parsed.workspace);
    }
  } catch {
    // ignore missing or invalid config
  }
  return null;
}

function saveWorkspaceConfig(workspace) {
  try {
    fs.mkdirSync(app.getPath("userData"), { recursive: true });
    fs.writeFileSync(getConfigPath(), JSON.stringify({ workspace }, null, 2), "utf8");
  } catch {
    // ignore write errors
  }
}

function resolveInitialWorkspace() {
  if (process.env.LOCAL_CHAT_WORKSPACE && fs.existsSync(process.env.LOCAL_CHAT_WORKSPACE)) {
    return path.resolve(process.env.LOCAL_CHAT_WORKSPACE);
  }
  const saved = loadSavedWorkspace();
  if (saved) return saved;
  const repoRoot = path.resolve(__dirname, "..");
  if (!app.isPackaged && fs.existsSync(repoRoot)) {
    return repoRoot;
  }
  const packagedRepoRoot = path.resolve(process.resourcesPath || "", "..", "..", "..");
  if (app.isPackaged && fs.existsSync(path.join(packagedRepoRoot, "package.json"))) {
    return packagedRepoRoot;
  }
  return process.cwd();
}

function getServerScriptPath() {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, "scripts", "local-ai-chat.mjs");
  }
  return path.resolve(__dirname, "..", "scripts", "local-ai-chat.mjs");
}

function findFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      const port = addr && typeof addr === "object" ? addr.port : 3100;
      srv.close(() => resolve(port));
    });
  });
}

async function ensureOllamaRunning() {
  try {
    const res = await fetch(`${OLLAMA_URL}/api/tags`, {
      signal: AbortSignal.timeout(1500),
    });
    if (res.ok) return;
  } catch {
    // Ollama is not running yet; attempt to start it hidden.
  }
  try {
    const ollama = spawn("ollama", ["serve"], {
      detached: true,
      windowsHide: true,
      stdio: "ignore",
    });
    ollama.on("error", () => {});
    ollama.unref();
  } catch {
    // Ignore if ollama binary is unavailable; UI will show offline state.
  }
}

async function waitForHealth(port, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  const healthUrl = `http://127.0.0.1:${port}/api/health`;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(healthUrl, { signal: AbortSignal.timeout(1000) });
      if (res.ok) return;
    } catch {
      // Server still starting
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Quantrix backend did not respond on ${healthUrl} within ${timeoutMs}ms.`);
}

function startChatServer(port) {
  const scriptPath = getServerScriptPath();
  if (!fs.existsSync(scriptPath)) {
    throw new Error(`Missing backend script at ${scriptPath}`);
  }
  const child = spawn(process.execPath, [scriptPath], {
    cwd: currentWorkspace,
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: "1",
      LOCAL_CHAT_PORT: String(port),
      LOCAL_CHAT_WORKSPACE: currentWorkspace,
    },
  });
  child.stdout?.on("data", (chunk) => process.stdout.write(`[quantrix-server] ${chunk}`));
  child.stderr?.on("data", (chunk) => process.stderr.write(`[quantrix-server] ${chunk}`));
  return child;
}

function stopChatServer() {
  if (!serverProcess) return;
  const proc = serverProcess;
  serverProcess = null;
  try {
    if (process.platform === "win32" && proc.pid) {
      spawn("taskkill", ["/pid", String(proc.pid), "/T", "/F"], { windowsHide: true });
    } else {
      proc.kill("SIGTERM");
    }
  } catch {
    // ignore cleanup errors
  }
}

async function switchWorkspace() {
  if (!mainWindow || !serverPort) return;
  const result = await dialog.showOpenDialog(mainWindow, {
    title: "Select Workspace Folder",
    defaultPath: currentWorkspace,
    properties: ["openDirectory"],
  });
  if (result.canceled || !result.filePaths?.length) return;
  const nextWorkspace = result.filePaths[0];
  try {
    const res = await fetch(`http://127.0.0.1:${serverPort}/api/workspace`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ workspace: nextWorkspace }),
    });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(body || `HTTP ${res.status}`);
    }
    currentWorkspace = nextWorkspace;
    saveWorkspaceConfig(currentWorkspace);
    mainWindow.setTitle(`Quantrix — ${currentWorkspace}`);
    mainWindow.reload();
  } catch (error) {
    dialog.showErrorBox(
      "Switch Workspace Failed",
      error instanceof Error ? error.message : String(error),
    );
  }
}

function buildMenu() {
  const template = [
    {
      label: "File",
      submenu: [
        {
          label: "Switch Workspace...",
          accelerator: "CmdOrCtrl+O",
          click: () => {
            void switchWorkspace();
          },
        },
        {
          label: "Reload",
          accelerator: "CmdOrCtrl+R",
          click: () => mainWindow?.reload(),
        },
        { type: "separator" },
        {
          label: "Quit",
          accelerator: "CmdOrCtrl+Q",
          click: () => app.quit(),
        },
      ],
    },
    { role: "editMenu" },
    {
      label: "View",
      submenu: [
        { role: "reload" },
        { role: "toggleDevTools" },
        { type: "separator" },
        { role: "resetZoom" },
        { role: "zoomIn" },
        { role: "zoomOut" },
        { type: "separator" },
        { role: "togglefullscreen" },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

async function createWindow() {
  serverPort = await findFreePort();
  void ensureOllamaRunning();
  serverProcess = startChatServer(serverPort);
  await waitForHealth(serverPort);

  const iconPath = path.join(__dirname, "build", "icon.png");
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 900,
    minHeight: 620,
    title: `Quantrix — ${currentWorkspace}`,
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    autoHideMenuBar: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  buildMenu();
  mainWindow.on("page-title-updated", (event) => event.preventDefault());
  await mainWindow.loadURL(`http://127.0.0.1:${serverPort}/`);
  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

app.whenReady().then(async () => {
  try {
    await createWindow();
  } catch (error) {
    dialog.showErrorBox(
      "Quantrix Startup Error",
      error instanceof Error ? error.message : String(error),
    );
    stopChatServer();
    app.quit();
  }
});

app.on("before-quit", () => {
  stopChatServer();
});

app.on("window-all-closed", () => {
  stopChatServer();
  app.quit();
});
