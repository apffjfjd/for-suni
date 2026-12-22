import test from 'node:test';
import assert from 'node:assert/strict';
import { renderHtml, safeJsonForHtml } from '../lib/site.mjs';

test('escapes HTML and embedded JSON', () => {
  const html = renderHtml({ title: '<hello>', intro: '"intro"', gallery: [{ title: '</script><script>alert(1)</script>' }] });
  assert.match(html, /&lt;hello&gt;/);
  assert.doesNotMatch(html, /<script>alert/);
  assert.equal(safeJsonForHtml({ value: '<x>' }), '{"value":"\\u003cx>"}');
});

test('renders an empty-folder message without failing', () => {
  const html = renderHtml({ title: '사진첩', intro: '소개', gallery: [] });
  assert.match(html, /아직 등록된 사진이 없습니다/);
  assert.match(html, /0개의 장면/);
});
