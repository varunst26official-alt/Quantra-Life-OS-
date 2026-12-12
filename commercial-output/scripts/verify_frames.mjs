import { chromium } from '@playwright/test';
import http from 'http';
import fs from 'fs';
import path from 'path';

const srv = http.createServer((req, res) => {
  const f = path.join('commercial-output', req.url.slice(1));
  if (fs.existsSync(f)) {
    const st = fs.statSync(f);
    res.writeHead(200, { 'Content-Type': 'video/mp4', 'Content-Length': st.size, 'Accept-Ranges': 'bytes' });
    fs.createReadStream(f).pipe(res);
  } else { res.writeHead(404); res.end(); }
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const port = srv.address().port;

const b = await chromium.launch({ headless: true, channel: 'chrome' });
const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
await p.setContent(`<body style="margin:0;background:#000"><video id="v" preload="auto" muted playsinline src="http://127.0.0.1:${port}/quantra-commercial-16x9.mp4" style="width:1920px;height:1080px"></video></body>`);
await p.evaluate(() => new Promise(res => {
  const v = document.getElementById('v');
  v.oncanplay = () => {
    v.play().then(() => {
      v.pause();
      v.onseeked = () => setTimeout(res, 350);
      v.currentTime = 20;
    }).catch(() => setTimeout(res, 500));
  };
}));
await p.screenshot({ path: 'C:/Users/Admin/.gemini/antigravity/brain/9282e259-53be-4163-b3c8-d35c4935b146/verify_16x9_20s.png' });

await p.setViewportSize({ width: 1080, height: 1920 });
await p.setContent(`<body style="margin:0;background:#000"><video id="v" preload="auto" muted playsinline src="http://127.0.0.1:${port}/quantra-commercial-9x16.mp4" style="width:1080px;height:1920px"></video></body>`);
await p.evaluate(() => new Promise(res => {
  const v = document.getElementById('v');
  v.oncanplay = () => {
    v.play().then(() => {
      v.pause();
      v.onseeked = () => setTimeout(res, 350);
      v.currentTime = 20;
    }).catch(() => setTimeout(res, 500));
  };
}));
await p.screenshot({ path: 'C:/Users/Admin/.gemini/antigravity/brain/9282e259-53be-4163-b3c8-d35c4935b146/verify_9x16_20s.png' });

await b.close(); srv.close();
console.log('Verified frames captured');
