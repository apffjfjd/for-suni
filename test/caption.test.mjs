import test from 'node:test';
import assert from 'node:assert/strict';
import { extractOutputText } from '../lib/caption.mjs';

test('extracts structured output text from a Responses API response', () => {
  const text = extractOutputText({ output: [{ type: 'message', content: [{ type: 'output_text', text: '{"title":"봄"}' }] }] });
  assert.equal(text, '{"title":"봄"}');
});

test('throws when the response has no generated text', () => {
  assert.throws(() => extractOutputText({ output: [] }), /output_text/);
});
