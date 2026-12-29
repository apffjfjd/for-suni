import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CAPTION_PROMPT_VERSION, captionFromFilename, captionImage } from '../lib/caption.mjs';
import { downloadImage, listFolders, listImages, parseFolderInput } from '../lib/drive.mjs';
import { renderHtml } from '../lib/site.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const assets = path.join(dist, 'assets');
const version = process.env.GITHUB_SHA || '';
const cacheFile = path.join(root, '.cache', 'captions.json');

const config = {
  driveApiKey: required('DRIVE_API_KEY'),
  browserDriveApiKey: process.env.DRIVE_BROWSER_API_KEY?.trim() || '',
  openaiApiKey: process.env.OPENAI_API_KEY?.trim() || '',
  folder: parseFolderInput(required('FOR_SUNI_DRIVE_FOLDER')),
  model: process.env.OPENAI_MODEL || 'gpt-6.3-astra',
  title: process.env.GALLERY_TITLE || '순이의 글비서',
  intro: process.env.GALLERY_INTRO || '사진을 고르고 이야기를 더해 네이버 블로그에 올릴 글을 완성하세요.',
};

if (!config.folder) throw new Error('FOR_SUNI_DRIVE_FOLDER must be a Google Drive folder ID or shared-folder URL');

await fs.rm(dist, { recursive: true, force: true });
await fs.mkdir(assets, { recursive: true });
const cache = await readJson(cacheFile, { entries: {} });
const [rootFiles, folders] = await Promise.all([
  listImages({ apiKey: config.driveApiKey, folder: config.folder }),
  listFolders({ apiKey: config.driveApiKey, folder: config.folder }),
]);
const sources = [
  ...(rootFiles.length || !folders.length ? [{ id: config.folder.id, name: '기본 사진', folder: config.folder, files: rootFiles }] : []),
  ...(await Promise.all(folders.map(async (folder) => ({
    id: folder.id,
    name: folder.name,
    folder: { id: folder.id, resourceKey: folder.resourceKey || '' },
    files: await listImages({
      apiKey: config.driveApiKey,
      folder: { id: folder.id, resourceKey: folder.resourceKey || '' },
    }),
  })))),
];
const fileCount = sources.reduce((sum, source) => sum + source.files.length, 0);

console.log(`Found ${fileCount} image(s) in ${sources.length} album(s).`);
if (!config.openaiApiKey) {
  console.log('OPENAI_API_KEY is not set. Using filename-based captions for uncached images.');
}
const albums = [];
let assetIndex = 0;
for (const source of sources) {
  const photos = [];
  for (let index = 0; index < source.files.length; index += 1) {
    const file = source.files[index];
    const image = await downloadImage({ apiKey: config.driveApiKey, folder: source.folder, file });
    assertSupportedImage(image.contentType, file.name);

    const fingerprint = [file.id, file.modifiedTime, config.model, CAPTION_PROMPT_VERSION].join(':');
    let caption = cache.entries[fingerprint];
    if (caption) {
      console.log(`[${++assetIndex}/${fileCount}] Reusing caption: ${source.name}/${file.name}`);
    } else if (config.openaiApiKey) {
      assetIndex += 1;
      console.log(`[${assetIndex}/${fileCount}] Creating caption: ${source.name}/${file.name}`);
      caption = await withRetries(() => captionImage({
        apiKey: config.openaiApiKey,
        model: config.model,
        bytes: image.bytes,
        contentType: image.contentType,
        filename: file.name,
      }));
      cache.entries[fingerprint] = caption;
      await writeJson(cacheFile, cache);
    } else {
      assetIndex += 1;
      console.log(`[${assetIndex}/${fileCount}] Using filename caption: ${source.name}/${file.name}`);
      caption = captionFromFilename(file.name);
    }

    const extension = extensionFor(image.contentType);
    const assetName = `${String(assetIndex).padStart(3, '0')}-${file.id.slice(0, 10)}.${extension}`;
    await fs.writeFile(path.join(assets, assetName), image.bytes);
    photos.push({ id: file.id, name: file.name, version: file.modifiedTime, ...caption, src: `./assets/${assetName}` });
  }
  albums.push({ id: source.id, name: source.name, photos });
}

const liveConfig = config.browserDriveApiKey
  ? { apiKey: config.browserDriveApiKey, folder: config.folder }
  : null;
// Keep root files for cached HTML. Relative module imports share the version directory.
const clientDirs = version ? [dist, path.join(dist, version)] : [dist];
await Promise.all(clientDirs.map((dir) => fs.mkdir(dir, { recursive: true })));
await Promise.all([
  ...clientDirs.flatMap((dir) => ['app.js', 'blog.js', 'style.css'].map((file) =>
    fs.copyFile(path.join(root, 'site', file), path.join(dir, file)))),
  fs.writeFile(path.join(dist, 'index.html'), renderHtml({ title: config.title, intro: config.intro, albums, liveConfig, version })),
  fs.writeFile(path.join(dist, '.nojekyll'), ''),
]);
console.log(`Built dist/ with ${fileCount} photo(s) in ${albums.length} album(s).`);

function required(name) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

async function readJson(filename, fallback) {
  try {
    return JSON.parse(await fs.readFile(filename, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return fallback;
    throw error;
  }
}

async function writeJson(filename, value) {
  await fs.mkdir(path.dirname(filename), { recursive: true });
  await fs.writeFile(filename, `${JSON.stringify(value, null, 2)}\n`);
}

function extensionFor(contentType) {
  return ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' })[contentType];
}

function assertSupportedImage(contentType, filename) {
  if (!extensionFor(contentType)) {
    throw new Error(`${filename} has unsupported image type ${contentType}. Use JPEG, PNG, WebP, or non-animated GIF.`);
  }
}

async function withRetries(operation, attempts = 3) {
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (attempt < attempts) await new Promise((resolve) => setTimeout(resolve, 1000 * (2 ** (attempt - 1))));
    }
  }
  throw lastError;
}
