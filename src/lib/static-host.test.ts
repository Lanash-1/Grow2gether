import assert from 'node:assert/strict';
import { test } from 'node:test';

import { normalizeBasePath, withBasePath } from './static-host.ts';

test('a base path is tidied, and an unusable one is refused', () => {
  assert.equal(normalizeBasePath(undefined), '');
  assert.equal(normalizeBasePath(''), '');
  assert.equal(normalizeBasePath('/'), '');
  assert.equal(normalizeBasePath('Grow2gether'), '/Grow2gether');
  assert.equal(normalizeBasePath('/Grow2gether/'), '/Grow2gether');
  assert.equal(normalizeBasePath(' /a/b/ '), '/a/b');
  assert.throws(() => normalizeBasePath('/a"><script>'), /Not a usable base path/);
  assert.throws(() => normalizeBasePath('/a b'), /Not a usable base path/);
});

test('the page links its own files under the base path', () => {
  const html = [
    '<link rel="manifest" href="/manifest.json" />',
    '<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />',
    '<script src="/Grow2gether/_expo/static/js/web/entry-abc.js" defer></script>',
    '<a href="https://example.com/x">out</a>',
    '<link rel="preconnect" href="//fonts.example" />',
    '<a href="#top">top</a>',
  ].join('\n');

  assert.equal(
    withBasePath(html, '/Grow2gether'),
    [
      '<link rel="manifest" href="/Grow2gether/manifest.json" />',
      '<link rel="apple-touch-icon" href="/Grow2gether/icons/apple-touch-icon.png" />',
      // Already under the base path: the build did this one.
      '<script src="/Grow2gether/_expo/static/js/web/entry-abc.js" defer></script>',
      // Other sites and in-page links are not the app's files.
      '<a href="https://example.com/x">out</a>',
      '<link rel="preconnect" href="//fonts.example" />',
      '<a href="#top">top</a>',
    ].join('\n'),
  );
});

test('at the root of a site the page is left as it is', () => {
  const html = '<link rel="manifest" href="/manifest.json" />';
  assert.equal(withBasePath(html, ''), html);
  assert.equal(withBasePath(html, '/'), html);
});

test('a path that only starts like the base path is not mistaken for it', () => {
  assert.equal(
    withBasePath('<img src="/Grow2gether-old/a.png">', '/Grow2gether'),
    '<img src="/Grow2gether/Grow2gether-old/a.png">',
  );
  const home = '<a href="/Grow2gether">home</a>';
  assert.equal(withBasePath(home, '/Grow2gether'), home);
});
