#!/usr/bin/env node
// Regenerates the Teams app icons in teams/jobnav from the JobNav dot mark.
//
//   color.png    192x192, opaque: the mark on the brand background
//   outline.png   32x32, transparent: a white mark, as Teams requires
//
// The mark is described as a grid of dots, measured from the 32x32 favicon, so
// the icons stay sharp at their sizes rather than being scaled-up bitmaps.
// Run with: node scripts/generate-teams-icons.mjs
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import sharp from 'sharp';

const BACKGROUND = '#B399F8';
const MARK = '#0A4444';

// Dot centres and radius in favicon pixels (a 32x32 square).
const DOT_RADIUS = 1.85;
const DOTS = [
  [24.15, 7.4],
  [7.9, 13.1],
  [18.75, 13.1],
  [24.15, 13.1],
  [7.9, 18.9],
  [13.3, 18.9],
  [18.75, 18.9],
  [24.15, 18.9],
  [7.9, 24.7],
  [13.3, 24.7],
  [18.75, 24.7],
  [24.15, 24.7],
];
const MARK_CENTRE = 16;

function markSvg({ size, scale, background, fill }) {
  // The favicon is 32 units wide; `scale` is how many output pixels one unit
  // becomes, with the mark centred in the output square.
  const offset = size / 2 - MARK_CENTRE * scale;
  const circles = DOTS.map(
    ([x, y]) =>
      `<circle cx="${(x * scale + offset).toFixed(2)}" cy="${(
        y * scale +
        offset
      ).toFixed(2)}" r="${(DOT_RADIUS * scale).toFixed(2)}" fill="${fill}"/>`,
  ).join('');
  const backdrop = background
    ? `<rect width="${size}" height="${size}" fill="${background}"/>`
    : '';
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${backdrop}${circles}</svg>`,
  );
}

const outDir = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  'teams',
  'jobnav',
);
await mkdir(outDir, { recursive: true });

await sharp(
  markSvg({ size: 192, scale: 6.5, background: BACKGROUND, fill: MARK }),
  { density: 72 },
)
  .flatten({ background: BACKGROUND })
  .removeAlpha()
  .png()
  .toFile(path.join(outDir, 'color.png'));

await sharp(
  markSvg({ size: 32, scale: 1.1, background: null, fill: '#FFFFFF' }),
)
  .ensureAlpha()
  .png()
  .toFile(path.join(outDir, 'outline.png'));

console.log(`Wrote icons to ${outDir}`);
