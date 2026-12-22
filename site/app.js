const initialGallery = JSON.parse(document.getElementById('gallery-data').textContent);
const liveConfig = JSON.parse(document.getElementById('drive-live-config').textContent);
const root = document.getElementById('gallery');
const count = document.querySelector('.count');
const generatedById = new Map(initialGallery.map((photo) => [photo.id, photo]));
let currentSignature = '';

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

function emptyState() {
  const section = document.createElement('section');
  section.className = 'empty-state';
  section.setAttribute('role', 'status');
  const mark = document.createElement('p');
  mark.className = 'empty-mark';
  mark.setAttribute('aria-hidden', 'true');
  mark.textContent = '○';
  const heading = document.createElement('h2');
  heading.textContent = '아직 등록된 사진이 없습니다';
  const message = document.createElement('p');
  message.textContent = '구글 드라이브 폴더에 사진을 추가하면 이곳에 이야기가 펼쳐집니다.';
  section.append(mark, heading, message);
  return section;
}

function render(gallery) {
  const signature = gallery.map((photo) => `${photo.id}:${photo.version}`).join('|');
  if (signature === currentSignature) return;
  currentSignature = signature;
  root.replaceChildren();
  count.textContent = `${gallery.length}개의 장면`;
  if (!gallery.length) {
    root.append(emptyState());
    return;
  }

  gallery.forEach((photo, index) => {
    const article = document.createElement('article');
    article.className = 'photo-card';
    const figure = document.createElement('figure');
    const image = document.createElement('img');
    image.src = photo.src;
    image.alt = photo.alt;
    image.loading = index < 2 ? 'eager' : 'lazy';
    image.decoding = 'async';
    const fallbacks = [...(photo.fallbacks || [])];
    image.addEventListener('error', () => {
      const next = fallbacks.shift();
      if (next) image.src = next;
    });
    const caption = document.createElement('figcaption');
    const number = document.createElement('span');
    number.className = 'number';
    number.textContent = String(index + 1).padStart(2, '0');
    const title = document.createElement('h2');
    title.textContent = photo.title;
    const description = document.createElement('p');
    description.textContent = photo.description;
    caption.append(number, title, description);
    figure.append(image, caption);
    article.append(figure);
    root.append(article);
    requestAnimationFrame(() => article.classList.add('visible'));
  });
}

function toLivePhoto(file) {
  const generated = generatedById.get(file.id);
  if (generated?.version === file.modifiedTime) return generated;
  const caption = captionFromFilename(file.name);
  const thumbnail = file.thumbnailLink
    ? file.thumbnailLink.replace(/=s\d+(-c)?$/, '') + '=s1920'
    : null;
  return {
    id: file.id,
    name: file.name,
    version: file.modifiedTime,
    ...caption,
    src: `https://lh3.googleusercontent.com/d/${encodeURIComponent(file.id)}=s1920`,
    fallbacks: [
      thumbnail,
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}?alt=media&key=${encodeURIComponent(liveConfig.apiKey)}`,
    ].filter(Boolean),
  };
}

async function refreshFromDrive() {
  const params = new URLSearchParams({
    q: `'${liveConfig.folder.id}' in parents and trashed = false and mimeType contains 'image/'`,
    fields: 'files(id,name,mimeType,modifiedTime,thumbnailLink)',
    pageSize: '1000',
    key: liveConfig.apiKey,
  });
  const headers = liveConfig.folder.resourceKey
    ? { 'X-Goog-Drive-Resource-Keys': `${liveConfig.folder.id}/${liveConfig.folder.resourceKey}` }
    : {};
  try {
    const response = await fetch(`https://www.googleapis.com/drive/v3/files?${params}`, { cache: 'no-store', headers });
    if (!response.ok) throw new Error(`Drive API ${response.status}`);
    const body = await response.json();
    const photos = (body.files || [])
      .filter((file) => !file.name.startsWith('.'))
      .sort((a, b) => a.name.localeCompare(b.name, 'ko', { numeric: true, sensitivity: 'base' }) || a.id.localeCompare(b.id))
      .map(toLivePhoto);
    render(photos);
  } catch (error) {
    console.warn('실시간 Drive 동기화 실패:', error);
  }
}

render(initialGallery);
if (liveConfig) {
  refreshFromDrive();
  setInterval(refreshFromDrive, Math.max(5000, liveConfig.pollMs || 15000));
}
