import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { orderHomePreload } from './home-preload.mjs';
import { resolve } from 'node:path';
import { site, products, output, publishable } from './paths.mjs';

rmSync(output, { recursive: true, force: true });
mkdirSync(output, { recursive: true });
cpSync(resolve(site, 'out'), output, { recursive: true, filter: publishable });
const home = resolve(output, 'index.html');
const fonts = JSON.parse(readFileSync(resolve(site, 'content/font-subsets.json'), 'utf8'));
writeFileSync(home, orderHomePreload(readFileSync(home, 'utf8'), fonts.bundle.path));
for (const path of ['simpleworth', 'keepfit', 'PDFLibrarian']) {
  cpSync(resolve(products, path), resolve(output, path), { recursive: true, filter: publishable });
}
cpSync(resolve(site, 'CNAME'), resolve(output, 'CNAME'));
writeFileSync(resolve(output, '.nojekyll'), '');
rmSync(resolve(site, 'out'), { recursive: true, force: true });
