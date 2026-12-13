/**
 * Generates the Bud mobile app's icons, launch logo, notification icon,
 * store graphics, and shared bud-mark.png directly from Bud's botanical SVG
 * brand geometry (no external raster logo files required).
 *
 * Writes into assets/, store/, and ../frontend/public/assets/images/bud-mark.png.
 * Run: `npm run icons`
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import sharp from 'sharp';

const root = resolve(import.meta.dirname, '..');
const brand = resolve(root, '../frontend/public/assets/images');

const CREAM = '#FFFDF8';
const CREAM_RGB = { r: 255, g: 253, b: 248, alpha: 1 };
const CLEAR = { r: 0, g: 0, b: 0, alpha: 0 };
const GREEN = '#236B3A';
const LEAF = '#2E8447';
const INK = '#1E4628';

/** Clean botanical sprout mark SVG (no background — transparent). */
function markSvg({ stroke = INK, leafFill = LEAF, leafOpacity = 1, smallLeafOpacity = 0.5 } = {}) {
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="512" height="512">
  <path d="M32 50V26" fill="none" stroke="${stroke}" stroke-width="4.2" stroke-linecap="round"/>
  <path d="M32 30c0-11 8.4-18 18.4-17-.4 10-6.8 17.4-18.4 17Z" fill="${leafFill}" fill-opacity="${leafOpacity}" stroke="${stroke}" stroke-width="3.4" stroke-linejoin="round"/>
  <path d="M32 36.5c0-8.4-6.4-14-14.4-13.2.4 7.6 5.2 13.6 14.4 13.2Z" fill="${leafFill}" fill-opacity="${smallLeafOpacity}" stroke="${stroke}" stroke-width="3.4" stroke-linejoin="round"/>
  <path d="M21 51c5-2.2 17-2.2 22 0" fill="none" stroke="${stroke}" stroke-width="3.8" stroke-linecap="round"/>
</svg>`);
}

/** Monochrome white silhouette SVG for Android adaptive mono & notification icons. */
function monoMarkSvg() {
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="512" height="512">
  <path d="M32 50V26" fill="none" stroke="#FFFFFF" stroke-width="4.6" stroke-linecap="round"/>
  <path d="M32 30c0-11 8.4-18 18.4-17-.4 10-6.8 17.4-18.4 17Z" fill="#FFFFFF" stroke="#FFFFFF" stroke-width="3.4" stroke-linejoin="round"/>
  <path d="M32 36.5c0-8.4-6.4-14-14.4-13.2.4 7.6 5.2 13.6 14.4 13.2Z" fill="#FFFFFF" stroke="#FFFFFF" stroke-width="3.4" stroke-linejoin="round"/>
  <path d="M21 51c5-2.2 17-2.2 22 0" fill="none" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round"/>
</svg>`);
}

/** Botanical Bud wordmark SVG for splash screen & store graphic. */
function logoSvg(width = 1000) {
  const height = Math.round(width * 0.36);
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 100" width="${width}" height="${height}">
  <rect x="10" y="14" width="72" height="72" rx="22" fill="#EBF7EE"/>
  <path d="M46 70V44" fill="none" stroke="${INK}" stroke-width="4.6" stroke-linecap="round"/>
  <path d="M46 49c0-12 9.2-19.6 20-18.5-.4 11-7.4 19-20 18.5Z" fill="${LEAF}" stroke="${INK}" stroke-width="3.8" stroke-linejoin="round"/>
  <path d="M46 56c0-9.2-7-15.4-15.8-14.5.4 8.4 5.7 15 15.8 14.5Z" fill="${LEAF}" fill-opacity="0.48" stroke="${INK}" stroke-width="3.8" stroke-linejoin="round"/>
  <path d="M35 71c5.2-2.2 16.8-2.2 22 0" fill="none" stroke="${INK}" stroke-width="4.2" stroke-linecap="round"/>
  <text x="102" y="72" fill="${INK}" font-family="Georgia, 'Times New Roman', serif" font-size="68" font-weight="700" letter-spacing="-1">Bud</text>
</svg>`);
}

async function save(path, buffer) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, buffer);
}

/** The mark `height` px tall, centred on a square of `size` px. */
async function markOn(size, height, background = CLEAR, svg = markSvg()) {
  const mark = await sharp(svg).resize({ height: Math.round(height) }).png().toBuffer();
  return sharp({ create: { width: size, height: size, channels: 4, background } })
    .composite([{ input: mark, gravity: 'center' }])
    .png()
    .toBuffer();
}

/** No alpha channel at all: the App Store rejects an icon that has one, even fully opaque. */
async function opaque(buffer) {
  return sharp(buffer).flatten({ background: CREAM }).removeAlpha().png().toBuffer();
}

// Shared Bud mark for web/mobile assistant badges.
const budMark512 = await markOn(512, 390, CLEAR, markSvg({ stroke: GREEN, leafFill: LEAF, leafOpacity: 0.9, smallLeafOpacity: 0.45 }));
await save(join(brand, 'bud-mark.png'), budMark512);

// Home-screen icon: cream square, botanical Bud sprout.
await save(join(root, 'assets/icon.png'), await opaque(await markOn(1024, 620, CREAM_RGB)));
// Android adaptive icon: only the middle ~66% is always visible.
await save(join(root, 'assets/adaptive-icon.png'), await markOn(1024, 480, CLEAR));
await save(join(root, 'assets/adaptive-icon-mono.png'), await markOn(1024, 480, CLEAR, monoMarkSvg()));
// Notification icon: white silhouette tinted green in app.json.
await save(join(root, 'assets/notification-icon.png'), await markOn(96, 76, CLEAR, monoMarkSvg()));
// Launch screen: Bud wordmark on cream.
await save(join(root, 'assets/splash-logo.png'), await sharp(logoSvg(1000)).png().toBuffer());

// Google Play and App Store assets.
await save(join(root, 'store/icon-512.png'), await opaque(await markOn(512, 310, CREAM_RGB)));
await save(join(root, 'store/icon-1024.png'), await opaque(await markOn(1024, 620, CREAM_RGB)));
const logo = await sharp(logoSvg(560)).png().toBuffer();
const line = Buffer.from(`<svg width="1024" height="500" xmlns="http://www.w3.org/2000/svg">
  <text x="512" y="376" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="38" font-weight="600" fill="${GREEN}">Gieo một hạt nhỏ · Nuôi cả tuổi thơ</text>
</svg>`);
const art = await Promise.all(['Bean', 'Tomato', 'SunFlower'].map((n) =>
  sharp(join(brand, `bud-icons/${n}.png`)).resize({ width: 120, height: 120, fit: 'contain', background: CLEAR }).png().toBuffer()));
const feature = await sharp({ create: { width: 1024, height: 500, channels: 4, background: CREAM_RGB } })
  .composite([
    { input: logo, top: 112, left: 232 },
    { input: line, top: 0, left: 0 },
    { input: art[0], top: 26, left: 40 },
    { input: art[1], top: 354, left: 864 },
    { input: art[2], top: 30, left: 864 },
  ])
  .png()
  .toBuffer();
await save(join(root, 'store/feature-graphic-1024x500.png'), await opaque(feature));

console.log('Bud assets/, store/, and frontend/public/assets/images/bud-mark.png written.');
