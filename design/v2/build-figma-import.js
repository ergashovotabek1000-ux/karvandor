// Assembles design/v2/*.src.html mockups into:
//   dist/<name>.html        — browser preview (sprite inlined, kv.css + assets linked)
//   dist/<name>.figma.html  — self-contained file for Figma html_to_figma import
//                              (CSS inlined, icons expanded from <use>, images base64)
// Usage: node design/v2/build-figma-import.js            (all *.src.html)
//        node design/v2/build-figma-import.js fleet       (one file)
const fs = require('fs');
const path = require('path');

const dir = __dirname;
const dist = path.join(dir, 'dist');
fs.mkdirSync(dist, { recursive: true });

const sprite = fs.readFileSync(path.join(dir, 'sprite.svg.html'), 'utf8');
const css = fs.readFileSync(path.join(dir, 'kv.css'), 'utf8');
const symbols = {};
sprite.replace(/<symbol id="([\w-]+)" viewBox="([^"]+)">([\s\S]*?)<\/symbol>/g, (_, id, vb, inner) => {
  symbols[id] = { vb, inner };
});

function build(name) {
  const src = fs.readFileSync(path.join(dir, `${name}.src.html`), 'utf8');

  // Preview: inline sprite, point CSS/assets one level up
  const preview = src
    .replace('<!--SPRITE-->', sprite)
    .replace('href="kv.css"', 'href="../kv.css"')
    .replace(/src="assets\//g, 'src="../assets/');
  fs.writeFileSync(path.join(dist, `${name}.html`), preview);

  // Figma: everything inline
  let html = src
    .replace('<!--SPRITE-->', '')
    .replace('<link rel="stylesheet" href="kv.css">', `<style>${css}</style>`)
    .replace(/<link href="https:\/\/fonts[^>]*>/, '');
  html = html.replace(/<svg([^>]*)><use href="#([\w-]+)"\/><\/svg>/g, (m, attrs, id) => {
    const s = symbols[id];
    if (!s) throw new Error(`${name}: unknown icon #${id}`);
    return `<svg${attrs} viewBox="${s.vb}">${s.inner}</svg>`;
  });
  html = html.replace(/src="assets\/([\w/-]+\.(jpg|png))"/g, (_, file, ext) => {
    const b64 = fs.readFileSync(path.join(dir, 'assets', file)).toString('base64');
    return `src="data:image/${ext === 'jpg' ? 'jpeg' : 'png'};base64,${b64}"`;
  });
  if (/<use /.test(html)) throw new Error(`${name}: unexpanded <use> left`);
  fs.writeFileSync(path.join(dist, `${name}.figma.html`), html);
  console.log(`${name}: preview + figma (${Math.round(html.length / 1024)} KB)`);
}

const only = process.argv[2];
const names = only ? [only] : fs.readdirSync(dir).filter(f => f.endsWith('.src.html')).map(f => f.replace('.src.html', ''));
names.forEach(build);
