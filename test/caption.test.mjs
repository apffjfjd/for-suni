import test from 'node:test';
import assert from 'node:assert/strict';
import { captionFromFilename, extractOutputText } from '../lib/caption.mjs';

test('creates a fallback caption from the filename', () => {
  assert.deepEqual(captionFromFilename('001_spring-picnic.jpg'), {
    title: 'spring picnic',
    description: 'spring picnic에 담긴 소중한 순간입니다.',
    alt: 'spring picnic 사진',
  });
  assert.equal(captionFromFilename('001.jpg').title, '소중한 순간');
});

test('extracts structured output text from a Responses API response', () => {
  const text = extractOutputText({ output: [{ type: 'message', content: [{ type: 'output_text', text: '{"title":"봄"}' }] }] });
  assert.equal(text, '{"title":"봄"}');
});

test('throws when the response has no generated text', () => {
  assert.throws(() => extractOutputText({ output: [] }), /output_text/);
});
