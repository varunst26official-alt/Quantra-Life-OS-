import { chromium } from '@playwright/test';
import fs from 'fs';

const mp3Path = 'C:/Users/Admin/.gemini/antigravity/brain/9282e259-53be-4163-b3c8-d35c4935b146/.user_uploaded/uploaded_media_1795116305881.mp3';
const outWav = 'C:/Windows/Temp/user_bgm.wav';

const b64 = fs.readFileSync(mp3Path).toString('base64');
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
const wavB64 = await page.evaluate(async (mp3b64) => {
  const bin = atob(mp3b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  const ctx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 48000 });
  const buf = await ctx.decodeAudioData(arr.buffer);
  const ch0 = buf.getChannelData(0);
  const ch1 = buf.numberOfChannels > 1 ? buf.getChannelData(1) : ch0;
  const len = ch0.length;
  const wav = new ArrayBuffer(44 + len * 4);
  const view = new DataView(wav);
  const writeStr = (off, s) => { for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i)); };
  writeStr(0, 'RIFF'); view.setUint32(4, 36 + len * 4, true); writeStr(8, 'WAVE');
  writeStr(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true);
  view.setUint16(22, 2, true); view.setUint32(24, 48000, true); view.setUint32(28, 48000 * 4, true);
  view.setUint16(32, 4, true); view.setUint16(34, 16, true);
  writeStr(36, 'data'); view.setUint32(40, len * 4, true);
  let p = 44;
  for (let i = 0; i < len; i++) {
    view.setInt16(p, Math.max(-1, Math.min(1, ch0[i])) * 32767, true); p += 2;
    view.setInt16(p, Math.max(-1, Math.min(1, ch1[i])) * 32767, true); p += 2;
  }
  const out = new Uint8Array(wav);
  let s = '';
  for (let i = 0; i < out.length; i += 8192) s += String.fromCharCode(...out.subarray(i, i + 8192));
  return btoa(s);
}, b64);
fs.writeFileSync(outWav, Buffer.from(wavB64, 'base64'));
await browser.close();
console.log('Decoded user_bgm.wav:', fs.statSync(outWav).size);
