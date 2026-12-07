// Builds a self-contained HTML (inline SVG icons + base64 images) from fleet.html
// for Figma's html_to_figma import. Usage: node design/v2/build-figma-import.js
const fs = require('fs');
const path = require('path');

const dir = __dirname;
let html = fs.readFileSync(path.join(dir, 'fleet.html'), 'utf8');

// 1. Collect <symbol> definitions
const symbols = {};
html.replace(/<symbol id="([\w-]+)" viewBox="([^"]+)">([\s\S]*?)<\/symbol>/g, (_, id, vb, inner) => {
  symbols[id] = { vb, inner };
});

// 2. Replace <svg ...><use href="#id"/></svg> with inline geometry
html = html.replace(/<svg([^>]*)><use href="#([\w-]+)"\/><\/svg>/g, (m, attrs, id) => {
  const s = symbols[id];
  if (!s) throw new Error('Unknown icon: ' + id);
  return `<svg${attrs} viewBox="${s.vb}">${s.inner}</svg>`;
});

// 3. Drop the sprite sheet and external font link
html = html.replace(/<svg width="0" height="0"[\s\S]*?<\/defs>\s*<\/svg>/, '');
html = html.replace(/<link href="https:\/\/fonts[^>]*>/, '');

// 4. Inline images as base64
html = html.replace(/src="assets\/([\w-]+\.(jpg|png))"/g, (_, file, ext) => {
  const b64 = fs.readFileSync(path.join(dir, 'assets', file)).toString('base64');
  return `src="data:image/${ext === 'jpg' ? 'jpeg' : 'png'};base64,${b64}"`;
});

const out = path.join(dir, 'fleet.figma.html');
fs.writeFileSync(out, html);
console.log('Wrote', out, Math.round(html.length / 1024) + ' KB', Object.keys(symbols).length + ' icons');
