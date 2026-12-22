import test from 'node:test';
import assert from 'node:assert/strict';
import { downloadImage, listFolders, parseFolderInput, sortDriveFiles } from '../lib/drive.mjs';

test('parses a Drive folder id and shared URL with resource key', () => {
  assert.deepEqual(parseFolderInput('1234567890_abc'), { id: '1234567890_abc', resourceKey: '' });
  assert.deepEqual(
    parseFolderInput('https://drive.google.com/drive/folders/1234567890_abc?resourcekey=hello'),
    { id: '1234567890_abc', resourceKey: 'hello' },
  );
  assert.equal(parseFolderInput('not a folder'), null);
});

test('sorts names naturally', () => {
  const result = sortDriveFiles([
    { id: 'b', name: '10.jpg' },
    { id: 'a', name: '2.jpg' },
    { id: 'c', name: '1.jpg' },
  ]);
  assert.deepEqual(result.map((file) => file.name), ['1.jpg', '2.jpg', '10.jpg']);
});

test('queries immediate child folders for album tabs', async () => {
  let requestedUrl = '';
  const folders = await listFolders({
    apiKey: 'key',
    folder: { id: 'folder12345', resourceKey: '' },
    fetchImpl: async (url) => {
      requestedUrl = url;
      return Response.json({ files: [{ id: 'child12345', name: '여행', mimeType: 'application/vnd.google-apps.folder' }] });
    },
  });
  assert.equal(folders[0].name, '여행');
  assert.match(new URL(requestedUrl).searchParams.get('q'), /mimeType = 'application\/vnd.google-apps.folder'/);
});

test('falls back from the resized image to Drive media', async () => {
  const urls = [];
  const fetchImpl = async (url) => {
    urls.push(url);
    if (url.includes('googleusercontent')) {
      return new Response('denied', { status: 403, headers: { 'content-type': 'text/plain' } });
    }
    return new Response(Uint8Array.from([1, 2, 3]), { headers: { 'content-type': 'image/jpeg' } });
  };
  const result = await downloadImage({
    apiKey: 'key',
    folder: { id: 'folder12345', resourceKey: '' },
    file: { id: 'image12345', name: 'photo.jpg', mimeType: 'image/jpeg' },
    fetchImpl,
  });
  assert.equal(result.contentType, 'image/jpeg');
  assert.deepEqual([...result.bytes], [1, 2, 3]);
  assert.equal(urls.length, 2);
});
