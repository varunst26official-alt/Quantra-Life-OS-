import { chromium } from '@playwright/test';
import http from 'http';
import fs from 'fs';
import path from 'path';

const OUT_ROOT = path.resolve('commercial-output');
const ROOT_PUBLIC = path.resolve('public');
const TMP_DIR = path.join(OUT_ROOT, '.tmp_compose');
fs.mkdirSync(TMP_DIR, { recursive: true });

const SCENES = [
  {
    type: 'intro',
    durationMs: 12500,
    badge: 'INTRODUCING QUANTRA STANDALONE',
    title: 'One calm, private space for your entire life.',
    subtitle: 'Money, fitness, daily habits, and goals — all on your device.',
  },
  {
    type: 'app',
    clip: '/clips/clip_01_intro_overview.mp4',
    durationMs: 22500,
    rate: 1.0,
    badge: '01 · PRIVATE COMMAND CENTRE',
    title: 'Life Overview & Cash Flow Clarity',
    subtitle: 'Start on-device or in your private Google Drive, and see goals, tasks, net worth & analytics at a glance.',
  },
  {
    type: 'app',
    clip: '/clips/clip_02_finance.mp4',
    durationMs: 28000,
    rate: 2.05,
    badge: '02 · COMPLETE FINANCE WORKSPACE',
    title: 'Money, Statements, Holdings & Vault',
    subtitle: 'Check monthly surplus, import bank & UPI statements, track stocks, EMIs, insurance & long-term goals.',
  },
  {
    type: 'app',
    clip: '/clips/clip_03_wellness.mp4',
    durationMs: 16000,
    rate: 1.0,
    badge: '03 · FITNESS, WORKOUTS & DIET',
    title: 'Anatomical Guides, Logger & Meal Plans',
    subtitle: 'Follow custom workouts, 18 two-frame anatomical form guides, rest timer & localized daily nutrition.',
  },
  {
    type: 'app',
    clip: '/clips/clip_04_operations.mp4',
    durationMs: 15500,
    rate: 1.0,
    badge: '04 · OPERATIONS & LIFE ADMIN',
    title: 'Tasks, Career Skills & Life Admin Vault',
    subtitle: 'Organize daily priorities, habit streaks, learning milestones, renewals, and important documents.',
  },
  {
    type: 'app',
    clip: '/clips/clip_05_ai_backup.mp4',
    durationMs: 11500,
    rate: 1.0,
    badge: '05 · OFFLINE AI & ENCRYPTED BACKUP',
    title: 'Quantrix Copilot & Zero-Server Sync',
    subtitle: 'Ask Quantrix offline anytime and export one-tap AES-256 encrypted backups whenever you need.',
  },
  {
    type: 'outro',
    durationMs: 9000,
    badge: 'QUANTRA STANDALONE',
    title: 'Your Life. Your Goals. One OS.',
    subtitle: 'Track. Plan. Progress.',
  },
];

function startAssetServer() {
  const mime = {
    '.html': 'text/html',
    '.mp4': 'video/mp4',
    '.webm': 'video/webm',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
  };
  const server = http.createServer((req, res) => {
    const cleanUrl = (req.url || '/').split('?')[0];
    if (cleanUrl === '/stage.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(buildStageHtml());
      return;
    }
    const candidates = [
      path.join(OUT_ROOT, cleanUrl.replace(/^\//, '')),
      path.join(ROOT_PUBLIC, cleanUrl.replace(/^\//, '')),
    ];
    for (const filePath of candidates) {
      if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
        const ext = path.extname(filePath).toLowerCase();
        const stat = fs.statSync(filePath);
        const range = req.headers.range;
        if (range && (ext === '.mp4' || ext === '.webm')) {
          const parts = range.replace(/bytes=/, '').split('-');
          const start = parseInt(parts[0], 10);
          const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1;
          res.writeHead(206, {
            'Content-Range': `bytes ${start}-${end}/${stat.size}`,
            'Accept-Ranges': 'bytes',
            'Content-Length': end - start + 1,
            'Content-Type': mime[ext] || 'application/octet-stream',
          });
          fs.createReadStream(filePath, { start, end }).pipe(res);
          return;
        }
        res.writeHead(200, {
          'Content-Type': mime[ext] || 'application/octet-stream',
          'Content-Length': stat.size,
        });
        fs.createReadStream(filePath).pipe(res);
        return;
      }
    }
    res.writeHead(404);
    res.end('Not found');
  });
  return new Promise((resolve) => server.listen(4189, '127.0.0.1', () => resolve(server)));
}

function buildStageHtml() {
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: 100vw; height: 100vh; overflow: hidden;
    background: radial-gradient(circle at 20% 20%, #1d4272 0%, #0b1d35 62%, #06101e 100%);
    font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
    color: #fbfaf6;
    display: flex; align-items: center; justify-content: center;
    position: relative;
  }
  .orb-1, .orb-2 {
    position: absolute; border-radius: 50%; pointer-events: none; filter: blur(40px);
    animation: floatOrb 12s ease-in-out infinite alternate;
  }
  .orb-1 {
    width: 48vw; height: 48vw; top: -12vw; left: -8vw;
    background: radial-gradient(circle, rgba(226,192,125,0.16) 0%, transparent 70%);
  }
  .orb-2 {
    width: 42vw; height: 42vw; bottom: -10vw; right: -6vw;
    background: radial-gradient(circle, rgba(56,189,248,0.12) 0%, transparent 70%);
    animation-delay: -5s;
  }
  .progress-track {
    position: fixed; bottom: 0; left: 0; right: 0; height: 4px;
    background: rgba(255,255,255,0.08); z-index: 50;
  }
  .progress-fill {
    height: 100%; background: linear-gradient(90deg, #c49a4e, #e2c07d);
    transition: width 0.6s ease;
  }

  .center-card {
    text-align: center; max-width: 82%; z-index: 2;
    animation: heroIn 0.85s cubic-bezier(0.16, 1, 0.3, 1) forwards;
  }
  .logo-lg {
    width: 190px; height: 190px; border-radius: 44px;
    box-shadow: 0 28px 70px rgba(0,0,0,0.55), 0 0 0 2px rgba(226,192,125,0.45);
    margin-bottom: 34px;
    animation: pulseLogo 3.2s ease-in-out infinite;
  }
  .badge {
    display: inline-block; font-size: 15px; font-weight: 800; letter-spacing: 0.14em;
    color: #e2c07d; text-transform: uppercase; margin-bottom: 14px;
    opacity: 0; animation: fadeUp 0.55s ease 0.1s forwards;
  }
  .title-hero {
    font-size: 54px; font-weight: 800; line-height: 1.12; margin-bottom: 18px;
    opacity: 0; animation: fadeUp 0.65s ease 0.22s forwards;
  }
  .sub-hero {
    font-size: 25px; font-weight: 500; color: #cbd5e1; line-height: 1.42;
    opacity: 0; animation: fadeUp 0.65s ease 0.34s forwards;
  }

  .stage-16x9 {
    display: flex; align-items: center; justify-content: center; gap: 68px;
    width: 100%; height: 100%; padding: 48px 80px; z-index: 2;
  }
  .stage-9x16 {
    display: flex; flex-direction: column; align-items: center; justify-content: space-between;
    width: 100%; height: 100%; padding: 62px 54px 48px; z-index: 2; text-align: center;
  }

  .phone-wrap {
    position: relative; flex-shrink: 0;
    padding: 14px; border-radius: 46px;
    background: linear-gradient(145deg, #2b384d 0%, #0d1524 100%);
    box-shadow: 0 36px 90px rgba(0,0,0,0.65), 0 0 0 2px rgba(226,192,125,0.45);
    animation: phoneEnter 0.85s cubic-bezier(0.16, 1, 0.3, 1) forwards;
    overflow: hidden;
  }
  .phone-screen {
    position: relative; overflow: hidden; border-radius: 34px; background: #0b1d35;
  }
  .stage-16x9 .phone-screen { width: 472px; height: 840px; }
  .stage-9x16 .phone-screen { width: 675px; height: 1200px; }

  .phone-screen video {
    width: 100%; height: 100%; object-fit: cover; display: block;
  }

  .copy-16x9 {
    flex: 1; min-width: 0; max-width: 960px;
  }
  .brand-row {
    display: flex; align-items: center; gap: 16px; margin-bottom: 28px;
    opacity: 0; animation: fadeUp 0.5s ease 0.05s forwards;
  }
  .brand-row img { width: 56px; height: 56px; border-radius: 14px; box-shadow: 0 8px 20px rgba(0,0,0,0.35); }
  .brand-row span { font-size: 24px; font-weight: 800; letter-spacing: 0.1em; }
  .title-main {
    font-size: 46px; font-weight: 800; line-height: 1.15; margin-bottom: 18px;
    opacity: 0; animation: fadeUp 0.6s ease 0.18s forwards;
  }
  .accent-bar {
    width: 0px; height: 4px; background: linear-gradient(90deg, #e2c07d, #c49a4e);
    border-radius: 2px; margin-bottom: 20px;
    animation: growBar 0.6s ease 0.28s forwards;
  }
  .desc-main {
    font-size: 24px; line-height: 1.48; color: #cbd5e1;
    opacity: 0; animation: fadeUp 0.6s ease 0.34s forwards;
  }

  .stage-9x16 .title-main { font-size: 38px; margin-bottom: 6px; }
  .stage-9x16 .desc-main { font-size: 21px; max-width: 920px; }
  .stage-9x16 .badge { font-size: 15px; margin-bottom: 8px; }

  @keyframes fadeUp {
    from { opacity: 0; transform: translateY(20px); }
    to { opacity: 1; transform: translateY(0); }
  }
  @keyframes heroIn {
    from { opacity: 0; transform: scale(0.94); }
    to { opacity: 1; transform: scale(1); }
  }
  @keyframes phoneEnter {
    from { opacity: 0; transform: perspective(1200px) rotateY(8deg) translateY(24px) scale(0.95); }
    to { opacity: 1; transform: perspective(1200px) rotateY(0deg) translateY(0) scale(1); }
  }
  @keyframes growBar {
    from { width: 0px; }
    to { width: 96px; }
  }
  @keyframes pulseLogo {
    0%, 100% { transform: scale(1); }
    50% { transform: scale(1.04); }
  }
  @keyframes floatOrb {
    from { transform: translate(0, 0); }
    to { transform: translate(35px, 25px); }
  }
</style>
</head>
<body>
  <div class="orb-1"></div>
  <div class="orb-2"></div>
  <div id="stage"></div>
  <div class="progress-track"><div id="pfill" class="progress-fill" style="width:0%"></div></div>
  <script>
    window.renderScene = async (sc, mode, pct) => {
      document.getElementById('pfill').style.width = pct + '%';
      const stage = document.getElementById('stage');
      stage.innerHTML = '';
      void stage.offsetWidth;

      if (sc.type === 'intro' || sc.type === 'outro') {
        stage.className = 'center-card';
        stage.innerHTML = \`
          <img class="logo-lg" src="/quantra-icon-512.png" />
          <div class="badge">\${sc.badge}</div>
          <div class="title-hero">\${sc.title}</div>
          <div class="sub-hero">\${sc.subtitle}</div>
        \`;
        return;
      }
      if (mode === '16x9') {
        stage.className = 'stage-16x9';
        stage.innerHTML = \`
          <div class="phone-wrap"><div class="phone-screen"><video id="vid" src="\${sc.clip}" autoplay muted playsinline></video></div></div>
          <div class="copy-16x9">
            <div class="brand-row"><img src="/quantra-icon-512.png" /><span>QUANTRA</span></div>
            <div class="badge">\${sc.badge}</div>
            <div class="title-main">\${sc.title}</div>
            <div class="accent-bar"></div>
            <div class="desc-main">\${sc.subtitle}</div>
          </div>
        \`;
      } else {
        stage.className = 'stage-9x16';
        stage.innerHTML = \`
          <div>
            <div class="badge">\${sc.badge}</div>
            <div class="title-main">\${sc.title}</div>
          </div>
          <div class="phone-wrap"><div class="phone-screen"><video id="vid" src="\${sc.clip}" autoplay muted playsinline></video></div></div>
          <div class="desc-main">\${sc.subtitle}</div>
        \`;
      }
      const vid = document.getElementById('vid');
      if (vid) {
        vid.playbackRate = sc.rate || 1.0;
        vid.play().catch(() => {});
      }
    };
  </script>
</body>
</html>`;
}

async function recordFormat(browser, mode, width, height, outName) {
  const ctx = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 1,
    recordVideo: { dir: TMP_DIR, size: { width, height } },
  });
  const page = await ctx.newPage();
  await page.goto('http://127.0.0.1:4189/stage.html', { waitUntil: 'networkidle' });

  for (let i = 0; i < SCENES.length; i++) {
    const sc = SCENES[i];
    const pct = Math.round(((i + 1) / SCENES.length) * 100);
    await page.evaluate(({ scene, m, p }) => window.renderScene(scene, m, p), { scene: sc, m: mode, p: pct });
    await page.waitForTimeout(sc.durationMs);
  }

  const video = page.video();
  await ctx.close();
  if (video) {
    const raw = await video.path();
    const dest = path.join(TMP_DIR, outName);
    fs.copyFileSync(raw, dest);
    console.log(`Composed ${mode}: ${dest}`);
  }
}

const server = await startAssetServer();
const browser = await chromium.launch({ headless: true });
try {
  await recordFormat(browser, '16x9', 1920, 1080, 'composed_16x9.webm');
  await recordFormat(browser, '9x16', 1080, 1920, 'composed_9x16.webm');
} finally {
  await browser.close();
  server.close();
}
