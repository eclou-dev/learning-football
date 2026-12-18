#!/usr/bin/env node
// Schneidet die von fetch-photos.mjs geladenen Rohbilder quadratisch zu und speichert sie
// als img/koepfe/<id>.jpg (360 × 360 px). Benötigt Playwright mit Chromium.
//
// Der Ausschnitt steht je Person in content/koepfe/fotos.json unter "crop":
//   { "x": 0.5, "y": 0.3, "s": 0.6 }  – Mittelpunkt (Anteil von Breite/Höhe) und Kantenlänge
//                                        (Anteil der kürzeren Bildseite). Ohne "crop": Mitte oben.
// Aufruf: node tools/crop-photos.mjs [id …]
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const FOTOS = join(root, 'content', 'koepfe', 'fotos.json');
const CACHE = join(root, 'tools', '.photo-cache');
const OUT = join(root, 'img', 'koepfe');
const SIZE = 360;

const { chromium } = createRequire(import.meta.url)('playwright');
const fotos = JSON.parse(readFileSync(FOTOS, 'utf8'));
const only = process.argv.slice(2);
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage();
for (const [id, f] of Object.entries(fotos.photos)) {
  if (only.length && !only.includes(id)) continue;
  const raw = join(CACHE, `${id}.jpg`);
  if (!f.src || !existsSync(raw)) continue;
  const dataUrl = 'data:image/jpeg;base64,' + readFileSync(raw).toString('base64');
  const crop = f.crop || { x: 0.5, y: 0.3, s: 1 };
  const b64 = await page.evaluate(async ({ dataUrl, crop, SIZE }) => {
    const img = new Image();
    img.src = dataUrl;
    await img.decode();
    const side = Math.min(img.width, img.height) * Math.min(1, crop.s);
    const sx = Math.max(0, Math.min(img.width - side, img.width * crop.x - side / 2));
    const sy = Math.max(0, Math.min(img.height - side, img.height * crop.y - side / 2));
    const c = document.createElement('canvas');
    c.width = c.height = SIZE;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, sx, sy, side, side, 0, 0, SIZE, SIZE);
    return c.toDataURL('image/jpeg', 0.82).split(',')[1];
  }, { dataUrl, crop, SIZE });
  writeFileSync(join(root, f.src), Buffer.from(b64, 'base64'));
  console.log(`✓ ${f.src}`);
}
await browser.close();
