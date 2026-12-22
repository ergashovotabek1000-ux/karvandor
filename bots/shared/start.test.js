const test = require('node:test');
const assert = require('node:assert/strict');
const { startUrl } = require('./start');

test('code adds startapp', () => {
  assert.equal(startUrl('AB12CD34', 'https://x', 'shop'), 'https://x/dl/index.html?bot=shop&startapp=AB12CD34');
});

test('non-code is ignored', () => {
  assert.equal(startUrl('hello', 'https://x', 'driver'), 'https://x/dl/index.html?bot=driver');
  assert.equal(startUrl('', 'https://x', 'admin'), 'https://x/dl/index.html?bot=admin');
  assert.equal(startUrl(undefined, 'https://x', 'cargo'), 'https://x/dl/index.html?bot=cargo');
  assert.equal(startUrl('ab12cd34', 'https://x', 'shop'), 'https://x/dl/index.html?bot=shop');
});

test('trailing slash on the app url is dropped', () => {
  assert.equal(startUrl('AB12CD34', 'https://x/', 'driver'), 'https://x/dl/index.html?bot=driver&startapp=AB12CD34');
});

const { webAppKeyboard } = require('./start');
test('webAppKeyboard puts each button on its own row and skips those without a url', () => {
  assert.deepEqual(webAppKeyboard([['A', 'https://a'], ['B', undefined], ['C', 'https://c']]), {
    inline_keyboard: [[{ text: 'A', web_app: { url: 'https://a' } }], [{ text: 'C', web_app: { url: 'https://c' } }]],
  });
});
