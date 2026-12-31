/**
 * Professional panellarni jsdom'da ishga tushirish (brauzersiz): dc-runtime + design.js + live.js.
 * fetch o'rniga `api(method, path, body)` funksiyasi beriladi (supertest yoki soxta javob).
 */
const fs = require('fs');
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');

const APPS = path.join(__dirname, '../../../apps');
const read = (p) => fs.readFileSync(path.join(APPS, p), 'utf8');

async function flush(w, n = 3) { for (let i = 0; i < n; i++) await new Promise((r) => w.setTimeout(r, 0)); }

/**
 * opts: { dir, url, config, api, live }
 *   live=false → faqat dizayn komponenti (namuna ma'lumotlar)
 */
async function openPanel(opts) {
  const errors = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', (e) => errors.push(String((e.detail && e.detail.stack) || e.message).slice(0, 400)));
  vc.on('error', (...a) => errors.push('console.error ' + a.map(String).join(' ')));
  const html = read(`${opts.dir}/index.html`).replace(/<script src=[^>]*><\/script>/g, '');
  const dom = new JSDOM(html, { url: opts.url || `http://localhost/${opts.dir}/`, runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole: vc });
  const w = dom.window;
  w.KARVANDOR_CONFIG = Object.assign({ apiBase: '', demo: true }, opts.config || {});
  w.fetch = async (url, init = {}) => {
    const body = init.body ? JSON.parse(init.body) : undefined;
    const r = await opts.api(init.method || 'GET', url, body, init.headers || {});
    return { ok: r.status < 400, status: r.status, json: async () => r.body };
  };
  w.eval(read('shared/dc-runtime.js'));
  w.eval(read('shared/pro/live-api.js'));
  w.eval(read(`${opts.dir}/design.js`) + '\n;window.__Design = Component;');
  if (opts.live === false) {
    w.DC.boot(w.__Design, {});
  } else {
    w.eval(read(`${opts.dir}/live.js`));
  }
  for (let i = 0; i < 40 && !w.__dcApp; i++) await flush(w); // live.js kirishni kutadi
  await flush(w, 10);
  const $ = (sel) => w.document.querySelector(sel);
  const $$ = (sel) => [...w.document.querySelectorAll(sel)];
  const text = () => w.document.getElementById('app').textContent.replace(/\s+/g, ' ');
  const button = (label) => $$('#app button').find((b) => (b.textContent.replace(/\s+/g, ' ').trim() === label) || b.getAttribute('aria-label') === label);
  async function click(label) {
    const b = typeof label === 'string' ? button(label) : label;
    if (!b) throw new Error(`Tugma topilmadi: ${label}. Ko'rinadigan: ${$$('#app button').map((x) => x.textContent.trim() || x.getAttribute('aria-label')).join(' | ')}`);
    b.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
    await flush(w, 12);
  }
  async function type(el, value) {
    el.value = value;
    el.dispatchEvent(new w.Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
    await flush(w, 4);
  }
  /** Barcha tugmalarni bir necha marta bosib chiqadi (har bosishdan keyin qayta chiziladi). */
  async function walk(rounds = 4) {
    let clicks = 0;
    for (let r = 0; r < rounds; r++) {
      const n = $$('#app button').length;
      for (let i = 0; i < n; i++) {
        const b = $$('#app button')[i];
        if (!b || b.disabled) continue;
        b.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
        clicks++;
        await flush(w, 2);
      }
    }
    return clicks;
  }
  return { w, errors, $, $$, text, click, type, walk, button, flush: () => flush(w, 12), close: () => { if (w.__dcApp) w.__dcApp.destroy(); w.close(); } };
}

module.exports = { openPanel, APPS };
