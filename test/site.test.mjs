import test from 'node:test';
import assert from 'node:assert/strict';
import { renderHtml, safeJsonForHtml } from '../lib/site.mjs';

test('escapes HTML and embedded JSON', () => {
  const html = renderHtml({ title: '<hello>', intro: '"intro"', gallery: [{ title: '</script><script>alert(1)</script>' }] });
  assert.match(html, /&lt;hello&gt;/);
  assert.doesNotMatch(html, /<script>alert/);
  assert.equal(safeJsonForHtml({ value: '<x>' }), '{"value":"\\u003cx>"}');
});
