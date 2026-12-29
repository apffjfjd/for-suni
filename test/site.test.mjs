import test from 'node:test';
import assert from 'node:assert/strict';
import { renderHtml, safeJsonForHtml } from '../lib/site.mjs';

test('escapes HTML and embedded JSON', () => {
  const html = renderHtml({ title: '<hello>', intro: '"intro"', albums: [{ id: 'a', name: '앨범', photos: [{ title: '</script><script>alert(1)</script>' }] }] });
  assert.match(html, /&lt;hello&gt;/);
  assert.doesNotMatch(html, /<script>alert/);
  assert.equal(safeJsonForHtml({ value: '<x>' }), '{"value":"\\u003cx>"}');
});

test('renders an empty-folder message without failing', () => {
  const html = renderHtml({ title: '사진첩', intro: '소개', albums: [] });
  assert.match(html, /아직 등록된 사진이 없습니다/);
  assert.match(html, /0개의 장면 · 0개의 앨범/);
});

test('embeds optional live Drive configuration', () => {
  const html = renderHtml({
    title: '사진첩',
    intro: '소개',
    albums: [],
    liveConfig: { apiKey: 'browser-key', folder: { id: 'folder-id' } },
  });
  assert.match(html, /drive-live-config/);
  assert.match(html, /browser-key/);
});

test('provides a labelled reader with a native return button for gallery entries', () => {
  const html = renderHtml({ title: '사진첩', intro: '소개', albums: [] });
  const reader = html.match(/<dialog id="reader"[^>]*>[\s\S]*?<\/dialog>/)?.[0];
  assert.match(reader, /aria-labelledby="readerTitle"/);
  assert.match(reader, /<h2 id="readerTitle">/);
  assert.match(reader, /<p id="readerBody">/);
  assert.match(reader, /<div id="readerPhoto">/);
  assert.match(reader, /<form method="dialog"><button[^>]*>← 목록으로<\/button>/);
});

test('loads the stylesheet and module graph from the same release directory', () => {
  const html = renderHtml({ title: 'Feed', intro: '', version: 'abc123' });
  assert.ok(html.includes('href="./abc123/style.css"'));
  assert.ok(html.includes('src="./abc123/app.js"'));
  assert.ok(renderHtml({}).includes('src="./app.js"'));
});
