'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('hard refresh button sits next to the sound toggle and bypasses cache', () => {
  const soundAt = html.indexOf('id="soundToggle"');
  const refreshAt = html.indexOf('id="hardRefreshBtn"');
  const settingsAt = html.indexOf('id="settingsOpenBtn"');
  assert.ok(soundAt >= 0 && refreshAt > soundAt && settingsAt > refreshAt, 'refresh button is right of sound toggle');
  assert.match(html, /id="hardRefreshBtn"[^>]*>[\s\S]*?<span>새로고침<\/span>/, 'button is labelled 새로고침');
  assert.match(html, /caches\.keys\(\)[\s\S]*?caches\.delete/, 'clears Cache Storage');
  assert.match(html, /getRegistrations\(\)[\s\S]*?unregister/, 'unregisters service worker');
  assert.match(html, /searchParams\.set\('fresh', String\(Date\.now\(\)\)\)/, 'cache-busting query');
  assert.match(html, /location\.replace/, 'reloads to the fresh URL');
});
