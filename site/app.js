import { albumCopyButton, setupBlog } from './blog.js';

const initialAlbums = JSON.parse(document.getElementById('gallery-data').textContent);
const liveConfig = JSON.parse(document.getElementById('drive-live-config').textContent);
const root = document.getElementById('gallery');
const reader = document.getElementById('reader');
const count = document.querySelector('.count');
const refreshButton = document.getElementById('refreshDrive');
const generatedById = new Map(initialAlbums.flatMap((album) => album.photos).map((photo) => [photo.id, photo]));
let albums = initialAlbums;
let selectedAlbumId = localStorage.getItem('selectedAlbumId') || initialAlbums[0]?.id || '';
const blog = setupBlog();

function captionFromFilename(filename) {
  const base = String(filename || '')
    .replace(/\.[^.]+$/, '')
    .replace(/^\d+[\s_.-]*/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const title = base || '소중한 순간';
  return { title, description: `${title}에 담긴 소중한 순간입니다.`, alt: `${title} 사진` };
}

function emptyState(message = '구글 드라이브 폴더에 사진을 추가하면 이곳에 이야기가 펼쳐집니다.') {
  const section = document.createElement('section');
  section.className = 'empty-state';
  section.setAttribute('role', 'status');
  const mark = document.createElement('p');
  mark.className = 'empty-mark';
  mark.setAttribute('aria-hidden', 'true');
  mark.textContent = '○';
  const heading = document.createElement('h2');
  heading.textContent = '아직 등록된 사진이 없습니다';
  const description = document.createElement('p');
  description.textContent = message;
  section.append(mark, heading, description);
  return section;
}

function renderAlbums() {
  const total = albums.reduce((sum, album) => sum + album.photos.length, 0);
  count.textContent = `${total}개의 장면 · ${albums.length}개의 앨범`;
  if (!albums.some((album) => album.id === selectedAlbumId)) selectedAlbumId = albums[0]?.id || '';

  root.replaceChildren(...(albums.length ? albums.map(feedEntry) : [emptyState()]));
  blog.updateAlbums(albums, selectedAlbumId);
}

function galleryImage(photo, loading) {
  const image = document.createElement('img');
  image.alt = photo.alt;
  image.loading = loading;
  image.decoding = 'async';
  const fallbacks = [...(photo.fallbacks || [])];
  image.addEventListener('error', () => {
    const next = fallbacks.shift();
    if (next) image.src = next;
  });
  image.src = photo.src;
  return image;
}

const placeholder = {
  alt: '사진이 없는 앨범',
  src: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600">
      <rect width="800" height="600" fill="#f2e9dc"/>
      <circle cx="535" cy="207" r="68" fill="#db956b"/>
      <path fill="#c2c4aa" d="M0 360 Q180 145 455 365 T800 305 V600 H0Z"/>
      <path fill="#879888" d="M0 440 Q220 545 450 395 T800 375 V600 H0Z"/>
    </svg>`),
};

function openReader(album) {
  document.getElementById('readerTitle').textContent = album.name;
  document.getElementById('readerBody').textContent = album.photos.length ? '' : '아직 등록된 사진이 없습니다.';
  const content = document.getElementById('readerPhoto');
  content.replaceChildren();
  album.photos.forEach((photo, index) => {
    const title = document.createElement('h3');
    title.textContent = photo.title;
    const description = document.createElement('p');
    description.textContent = photo.description;
    content.append(galleryImage(photo, index ? 'lazy' : 'eager'), title, description);
  });
  if (!album.photos.length) content.append(galleryImage(placeholder, 'eager'));
  const toolbar = reader.querySelector('form');
  toolbar.querySelector('.copy-album')?.remove();
  toolbar.append(albumCopyButton(album));
  reader.showModal();
  reader.scrollTop = 0;
}

function feedEntry(album, index) {
  const article = document.createElement('article');
  article.className = 'album';
  const heading = document.createElement('h2');
  const title = document.createElement('button');
  title.type = 'button';
  title.textContent = album.name;
  title.setAttribute('aria-haspopup', 'dialog');
  title.addEventListener('click', () => openReader(album));
  heading.append(title);
  const frame = document.createElement('div');
  frame.className = 'carousel';
  const slide = document.createElement('div');
  const counter = document.createElement('span');
  counter.setAttribute('aria-live', 'polite');
  const photos = album.photos;
  let current = 0;
  function show(position) {
    current = photos.length ? (position + photos.length) % photos.length : 0;
    slide.replaceChildren(galleryImage(photos[current] || placeholder, index ? 'lazy' : 'eager'));
    counter.textContent = photos.length ? `${current + 1} / ${photos.length}` : '사진 없음';
  }
  frame.append(slide, counter);
  if (photos.length > 1) {
    for (const step of [-1, 1]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = step < 0 ? 'prev' : 'next';
      button.setAttribute('aria-label', step < 0 ? '이전 사진' : '다음 사진');
      button.addEventListener('click', () => show(current + step));
      frame.append(button);
    }
  }
  show(0);
  const header = document.createElement('header');
  header.append(heading, albumCopyButton(album));
  article.append(header, frame);
  return article;
}

function toLivePhoto(file) {
  const generated = generatedById.get(file.id);
  if (generated?.version === file.modifiedTime) return generated;
  const thumbnail = file.thumbnailLink ? file.thumbnailLink.replace(/=s\d+(-c)?$/, '') + '=s1920' : null;
  return {
    id: file.id,
    name: file.name,
    version: file.modifiedTime,
    ...captionFromFilename(file.name),
    src: `https://lh3.googleusercontent.com/d/${encodeURIComponent(file.id)}=s1920`,
    fallbacks: [
      thumbnail,
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}?alt=media&key=${encodeURIComponent(liveConfig.apiKey)}`,
    ].filter(Boolean),
  };
}

async function fetchChildren(folder) {
  const params = new URLSearchParams({
    q: `'${folder.id}' in parents and trashed = false`,
    fields: 'files(id,name,mimeType,modifiedTime,resourceKey,thumbnailLink)',
    pageSize: '1000',
    key: liveConfig.apiKey,
  });
  const headers = folder.resourceKey
    ? { 'X-Goog-Drive-Resource-Keys': `${folder.id}/${folder.resourceKey}` }
    : {};
  const response = await fetch(`https://www.googleapis.com/drive/v3/files?${params}`, { cache: 'no-store', headers });
  if (!response.ok) throw new Error(`Drive API ${response.status}`);
  const body = await response.json();
  return (body.files || []).filter((file) => !file.name.startsWith('.'));
}

const byName = (a, b) => a.name.localeCompare(b.name, 'ko', { numeric: true, sensitivity: 'base' }) || a.id.localeCompare(b.id);

async function refreshFromDrive() {
  refreshButton.disabled = true;
  refreshButton.textContent = '불러오는 중…';
  try {
    const rootFiles = await fetchChildren(liveConfig.folder);
    const folders = rootFiles.filter((file) => file.mimeType === 'application/vnd.google-apps.folder').sort(byName);
    const rootPhotos = rootFiles.filter((file) => file.mimeType.startsWith('image/')).sort(byName).map(toLivePhoto);
    const childAlbums = await Promise.all(folders.map(async (folder) => ({
      id: folder.id,
      name: folder.name,
      photos: (await fetchChildren({ id: folder.id, resourceKey: folder.resourceKey || '' }))
        .filter((file) => file.mimeType.startsWith('image/'))
        .sort(byName)
        .map(toLivePhoto),
    })));
    albums = [
      ...(rootPhotos.length || !childAlbums.length ? [{ id: liveConfig.folder.id, name: '기본 사진', photos: rootPhotos }] : []),
      ...childAlbums,
    ];
    renderAlbums();
  } catch (error) {
    console.warn('Drive 사진 새로고침 실패:', error);
    refreshButton.textContent = '새로고침 실패 · 다시 시도';
    return;
  } finally {
    refreshButton.disabled = false;
  }
  refreshButton.textContent = '사진 새로고침';
}

renderAlbums();
if (liveConfig) {
  refreshButton.addEventListener('click', refreshFromDrive);
  refreshFromDrive();
}
