import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import sharp from 'sharp';
import { site } from './paths.mjs';

const apps = JSON.parse(readFileSync(resolve(site, 'content/icon-gallery.json'), 'utf8'));
const series = JSON.parse(readFileSync(resolve(site, 'content/icon-series.json'), 'utf8'));
const initial = {};
for (const collection of series) {
  const target = resolve(site, 'public/images/icons', collection.id);
  mkdirSync(target, { recursive: true });
  for (const app of apps) {
    const key = collection.id + '/' + app.id;
    const image = sharp(resolve(site, 'public/icon-gallery', key + '.webp'));
    await image.clone().resize(192).webp({ quality: 86, alphaQuality: 90, effort: 5 })
      .toFile(resolve(target, app.id + '.webp'));
    // Only the first grid and the six sample cameras are visible before interaction.
    if (collection === series[0] || app === apps[0]) {
      const tiny = await image.resize(48).webp({ quality: 68, alphaQuality: 65 }).toBuffer();
      initial[key] = 'data:image/webp;base64,' + tiny.toString('base64');
    }
  }
}
writeFileSync(resolve(site, 'content/icon-initial.json'), JSON.stringify(initial, null, 2) + '\n');
