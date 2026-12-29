import { setupBlog } from './blog.js';

const initialAlbums = JSON.parse(document.getElementById('gallery-data').textContent);
const liveConfig = JSON.parse(document.getElementById('drive-live-config').textContent);
const root = document.getElementById('gallery');
const reader = document.getElementById('reader');
const tabs = document.getElementById('albumTabs');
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

  tabs.replaceChildren();
  tabs.hidden = albums.length < 2;
  albums.forEach((album) => {
    const button = document.createElement('button');
    const selected = album.id === selectedAlbumId;
    button.type = 'button';
    button.className = 'album-tab';
    button.setAttribute('role', 'tab');
    button.setAttribute('aria-selected', String(selected));
    button.textContent = `${album.name} ${album.photos.length}`;
    button.addEventListener('click', () => {
      selectedAlbumId = album.id;
      localStorage.setItem('selectedAlbumId', selectedAlbumId);
      renderAlbums();
    });
    tabs.append(button);
  });

  const selected = albums.find((album) => album.id === selectedAlbumId);
  renderPhotos(selected?.photos || [], selected ? `${selected.name} 폴더에 사진을 추가해 주세요.` : undefined);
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

function openReader(photo) {
  document.getElementById('readerTitle').textContent = photo.title;
  document.getElementById('readerBody').textContent = photo.description;
  document.getElementById('readerPhoto').replaceChildren(galleryImage(photo, 'eager'));
  reader.showModal();
  reader.scrollTop = 0;
}

function renderPhotos(photos, emptyMessage) {
  root.replaceChildren();
  if (!photos.length) {
    root.append(emptyState(emptyMessage));
    return;
  }
  photos.forEach((photo, index) => {
    const article = document.createElement('article');
    article.className = 'photo-card';
    const figure = document.createElement('figure');
    const image = galleryImage(photo, index < 2 ? 'eager' : 'lazy');
    const caption = document.createElement('figcaption');
    const number = document.createElement('span');
    number.className = 'number';
    number.textContent = String(index + 1).padStart(2, '0');
    const title = document.createElement('h2');
    title.textContent = photo.title;
    const description = document.createElement('p');
    description.textContent = photo.description;
    const read = document.createElement('button');
    read.type = 'button';
    read.className = 'read-story';
    read.textContent = '본문 보기 →';
    read.setAttribute('aria-label', `${photo.title} 본문 보기`);
    read.setAttribute('aria-haspopup', 'dialog');
    read.addEventListener('click', () => openReader(photo));
    caption.append(number, title, description, read);
    figure.append(image, caption);
    article.append(figure);
    root.append(article);
    requestAnimationFrame(() => article.classList.add('visible'));
  });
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
