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
// The gallery's default series and six camera samples should arrive before
// any script or font downloads. Client navigations can use the same AVIF by URL.
const gallery = resolve(output, 'icons/index.html');
const sheets = JSON.parse(readFileSync(resolve(site, 'content/icon-sheets.json'), 'utf8'));
const first = readFileSync(resolve(output, '.' + sheets.first)).toString('base64');
const critical = '<style>:root{--first-icon-sheet:url(data:image/avif;base64,' + first + ')}</style>';
const galleryHtml = readFileSync(gallery, 'utf8').replace(/<head>[^]*?<\/head>/, head => {
  const hints = new Map();
  const rest = head.replace(/<link\b[^>]*>/g, tag => {
    if (!tag.includes('rel="preload"') || !tag.includes('as="font"')) return tag;
    hints.set(tag.match(/href="([^"]+)"/)[1], tag);
    return '';
  });
  const last = [...rest.matchAll(/<link rel="stylesheet"[^>]*>/g)].at(-1);
  const end = last.index + last[0].length;
  return rest.slice(0, end) + critical + [...hints.values()].join('') + rest.slice(end);
});
writeFileSync(gallery, galleryHtml);
for (const path of ['simpleworth', 'keepfit', 'PDFLibrarian']) {
  cpSync(resolve(products, path), resolve(output, path), { recursive: true, filter: publishable });
}
cpSync(resolve(site, 'CNAME'), resolve(output, 'CNAME'));
writeFileSync(resolve(output, '.nojekyll'), '');
rmSync(resolve(site, 'out'), { recursive: true, force: true });
