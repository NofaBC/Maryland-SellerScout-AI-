import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = resolve(root, 'public');
await mkdir(output, { recursive: true });
// Refuse to reuse an output directory containing any unexpected public files.
const existing = await readdir(output);
if (existing.some(name => !['index.html', 'vendor'].includes(name))) {
  throw new Error('Unexpected public output: build stopped to prevent accidental disclosure');
}
const source = await readFile(resolve(root, 'index.html'), 'utf8');
const placeholder = '<meta name="carto-basemaps-key" content="">';
if (source.split(placeholder).length !== 2) throw new Error('Expected exactly one empty CARTO key placeholder');
// Deliberately public, browser-restricted basemap key only. Never inject server credentials.
const key = (process.env.PUBLIC_CARTO_BASEMAPS_KEY ?? '').trim();
const escapeAttribute = value => value.replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[character]));
const html = source.replace(placeholder, () => `<meta name="carto-basemaps-key" content="${escapeAttribute(key)}">`);
// Only the pinned, checked-in map assets are allowed in the public vendor tree.
const assets = [
  'leaflet.js', 'leaflet.css', 'LICENSE',
  'images/layers.png', 'images/layers-2x.png',
  'images/marker-icon.png', 'images/marker-icon-2x.png', 'images/marker-shadow.png'
];
const expectedFiles = new Set(['index.html', ...assets.map(asset => `vendor/leaflet/${asset}`)]);
async function checkOutput(directory, prefix = '') {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const relative = `${prefix}${entry.name}`;
    if (entry.isSymbolicLink()) throw new Error('Unexpected public symlink');
    if (entry.isDirectory()) await checkOutput(resolve(directory, entry.name), `${relative}/`);
    else if (!expectedFiles.has(relative)) throw new Error('Unexpected public output');
  }
}
await checkOutput(output);
await writeFile(resolve(output, 'index.html'), html);
for (const asset of assets) {
  const destination = resolve(output, 'vendor/leaflet', asset);
  await mkdir(resolve(destination, '..'), { recursive: true });
  await copyFile(resolve(root, 'vendor/leaflet', asset), destination);
}
console.log('Static prototype built; Stage 1 engine and private data are not published.');
