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
