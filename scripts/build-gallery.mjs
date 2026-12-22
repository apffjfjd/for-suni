import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CAPTION_PROMPT_VERSION, captionFromFilename, captionImage } from '../lib/caption.mjs';
import { downloadImage, listImages, parseFolderInput } from '../lib/drive.mjs';
import { renderHtml } from '../lib/site.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const assets = path.join(dist, 'assets');
const cacheFile = path.join(root, '.cache', 'captions.json');

const config = {
  driveApiKey: required('DRIVE_API_KEY'),
  browserDriveApiKey: process.env.DRIVE_BROWSER_API_KEY?.trim() || '',
  openaiApiKey: process.env.OPENAI_API_KEY?.trim() || '',
  folder: parseFolderInput(required('FOR_SUNI_DRIVE_FOLDER')),
  model: process.env.OPENAI_MODEL || 'gpt-6.3-astra',
  title: process.env.GALLERY_TITLE || '우리의 장면들',
  intro: process.env.GALLERY_INTRO || '사진 속에 머문 순간을 한 장씩 천천히 만나보세요.',
};

if (!config.folder) throw new Error('FOR_SUNI_DRIVE_FOLDER must be a Google Drive folder ID or shared-folder URL');

await fs.rm(dist, { recursive: true, force: true });
await fs.mkdir(assets, { recursive: true });
const cache = await readJson(cacheFile, { entries: {} });
const files = await listImages({ apiKey: config.driveApiKey, folder: config.folder });

console.log(`Found ${files.length} image(s) in Google Drive.`);
if (!config.openaiApiKey) {
  console.log('OPENAI_API_KEY is not set. Using filename-based captions for uncached images.');
}
const gallery = [];
for (let index = 0; index < files.length; index += 1) {
  const file = files[index];
  const image = await downloadImage({ apiKey: config.driveApiKey, folder: config.folder, file });
  assertSupportedImage(image.contentType, file.name);

  const fingerprint = [file.id, file.modifiedTime, config.model, CAPTION_PROMPT_VERSION].join(':');
  let caption = cache.entries[fingerprint];
  if (caption) {
    console.log(`[${index + 1}/${files.length}] Reusing caption: ${file.name}`);
  } else if (config.openaiApiKey) {
    console.log(`[${index + 1}/${files.length}] Creating caption: ${file.name}`);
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
    console.log(`[${index + 1}/${files.length}] Using filename caption: ${file.name}`);
    caption = captionFromFilename(file.name);
  }

  const extension = extensionFor(image.contentType);
  const assetName = `${String(index + 1).padStart(3, '0')}-${file.id.slice(0, 10)}.${extension}`;
  await fs.writeFile(path.join(assets, assetName), image.bytes);
  gallery.push({ id: file.id, name: file.name, version: file.modifiedTime, ...caption, src: `./assets/${assetName}` });
}

const liveConfig = config.browserDriveApiKey
  ? { apiKey: config.browserDriveApiKey, folder: config.folder, pollMs: 15000 }
  : null;
await Promise.all([
  fs.copyFile(path.join(root, 'site', 'app.js'), path.join(dist, 'app.js')),
  fs.copyFile(path.join(root, 'site', 'style.css'), path.join(dist, 'style.css')),
  fs.writeFile(path.join(dist, 'index.html'), renderHtml({ title: config.title, intro: config.intro, gallery, liveConfig })),
  fs.writeFile(path.join(dist, '.nojekyll'), ''),
]);
console.log(`Built dist/ with ${gallery.length} photo(s).`);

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
