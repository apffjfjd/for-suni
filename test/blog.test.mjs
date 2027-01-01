import test from 'node:test';
import assert from 'node:assert/strict';
import { albumCopyButton, formatAlbumPost } from '../site/blog.js';

const album = {
  name: '서울 & 부산',
  photos: [
    { title: '첫 사진', description: '아침\n<풍경>', src: './assets/1.jpg' },
    { title: '둘째 사진', description: '저녁', src: './assets/2.jpg' },
  ],
};
const baseURI = 'https://example.org/for-suni/';

test('copies all album photos and captions in reader order', () => {
  const post = formatAlbumPost(album, baseURI);
  assert.equal(post.text, '서울 & 부산\n\n첫 사진\n아침\n<풍경>\n\n둘째 사진\n저녁');
  assert.match(post.html, /서울 &amp; 부산.*1\.jpg.*아침<br>&lt;풍경&gt;.*2\.jpg.*저녁/);
  assert.ok(post.html.includes(baseURI + 'assets/1.jpg'));
});

test('album copy button writes both formats without submitting the reader form', async t => {
  const formats = new Map();
  const doc = new EventTarget();
  doc.baseURI = baseURI;
  doc.createElement = () => ({ setAttribute() {}, addEventListener(name, fn) { this[name] = fn; } });
  doc.execCommand = () => {
    const event = new Event('copy', { cancelable: true });
    event.clipboardData = { setData: (type, value) => formats.set(type, value) };
    doc.dispatchEvent(event);
  };
  globalThis.document = doc;
  t.after(() => { delete globalThis.document; });
  t.mock.method(globalThis, 'setTimeout', () => {});
  assert.ok(albumCopyButton({ photos: [] }).disabled);
  const button = albumCopyButton(album);
  assert.equal(button.type, 'button');
  await button.click();
  const expected = formatAlbumPost(album, baseURI);
  assert.equal(formats.get('text/html'), expected.html);
  assert.equal(formats.get('text/plain'), expected.text);
  assert.equal(button.textContent, '복사 완료');
  assert.equal(button.disabled, false);
});
