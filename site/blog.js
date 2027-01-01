function ordinal(index) {
  return String(index + 1).padStart(3, '0');
}

function escapeHtml(value) {
  const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return String(value ?? '').replace(/[&<>"']/g, (character) => entities[character]);
}

export function formatBlogPost({ title, body, selected, baseUrl }) {
  const titleText = title.trim();
  const bodyText = body.trim();
  const bodyHtml = bodyText.split(/\r?\n(?:[ \t]*\r?\n)+/)
    .filter(Boolean)
    .map((paragraph) => `<p>${escapeHtml(paragraph).replace(/\r?\n/g, '<br>')}</p>`);
  const photoHtml = selected.map(({ photo, caption }) => {
    const url = new URL(photo.src, baseUrl);
    const image = ['https:', 'http:'].includes(url.protocol)
      ? `<p><img src="${escapeHtml(url.href)}" alt="${escapeHtml(photo.alt || photo.title)}" style="max-width:100%;height:auto"></p>` : '';
    const description = caption.trim();
    return image + `<p><strong>${escapeHtml(photo.title)}</strong>${description ? `<br>${escapeHtml(description).replace(/\r?\n/g, '<br>')}` : ''}</p>`;
  });
  const photoText = selected.map(({ photo, caption }) =>
    [photo.title, caption.trim()].filter(Boolean).join('\n'));
  return {
    html: [titleText ? `<h2>${escapeHtml(titleText)}</h2>` : '', ...bodyHtml, ...photoHtml].join(''),
    text: [titleText, bodyText, ...photoText].filter(Boolean).join('\n\n'),
  };
}

export function formatAlbumPost(album, baseUrl) {
  return formatBlogPost({
    title: album.name,
    body: '',
    selected: album.photos.map(photo => ({ photo, caption: photo.description || '' })),
    baseUrl,
  });
}

export async function copyPost(post) {
  // Embedded browsers can defer the asynchronous clipboard permission prompt.
  // Write through the user-initiated copy event when the browser supports it.
  let wroteFormats = false;
  const writeFormats = (event) => {
    if (!event.clipboardData) return;
    event.clipboardData.setData('text/html', post.html);
    event.clipboardData.setData('text/plain', post.text);
    event.preventDefault();
    wroteFormats = true;
  };
  document.addEventListener('copy', writeFormats);
  try {
    document.execCommand?.('copy');
  } finally {
    document.removeEventListener('copy', writeFormats);
  }
  if (!wroteFormats) {
    await navigator.clipboard.write([new ClipboardItem({
      'text/html': new Blob([post.html], { type: 'text/html' }),
      'text/plain': new Blob([post.text], { type: 'text/plain' }),
    })]);
  }
}

export function albumCopyButton(album) {
  const label = '전체 글 복사';
  let reset;
  const button = action(label, async () => {
    clearTimeout(reset);
    button.disabled = true;
    try {
      await copyPost(formatAlbumPost(album, document.baseURI));
      button.textContent = '복사 완료';
    } catch {
      button.textContent = '복사 실패';
    } finally {
      button.disabled = false;
      reset = setTimeout(() => { button.textContent = label; }, 2500);
    }
  });
  button.className = 'copy-album';
  button.setAttribute('aria-live', 'polite');
  button.disabled = !album.photos.length;
  button.title = button.disabled ? '복사할 사진이 없습니다' : album.name + ' · 사진과 설명 모두 복사';
  return button;
}

function photoImage(photo) {
  const image = document.createElement('img');
  const sources = [photo.src, ...(photo.fallbacks || [])];
  image.alt = '';
  image.loading = 'lazy';
  image.addEventListener('error', () => {
    if (sources.length) image.src = sources.shift();
  });
  image.src = sources.shift();
  return image;
}

function action(label, handler) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.addEventListener('click', handler);
  return button;
}

export function setupBlog() {
  const get = (id) => document.getElementById(id);
  const panel = get('blog');
  const albumSelect = get('blogAlbum');
  const photos = get('blogPhotos');
  const order = get('blogOrder');
  const title = get('blogTitle');
  const body = get('blogBody');
  const status = get('blogStatus');
  const preview = get('blogPreview');
  const copyAll = get('blogCopyAll');
  const selected = [];
  let albums = [];
  let post;

  function updatePreview() {
    post = formatBlogPost({ title: title.value, body: body.value, selected, baseUrl: document.baseURI });
    preview.innerHTML = post.html || '<p>사진을 고르거나 제목과 본문을 입력하면 여기에 전체 글이 표시됩니다.</p>';
    copyAll.disabled = !post.html;
  }

  function updatePhotoButtons() {
    for (const button of photos.querySelectorAll('button')) {
      const index = selected.findIndex(({ photo }) => photo.id === button.dataset.photo);
      button.setAttribute('aria-pressed', String(index >= 0));
      button.querySelector('.blog-selection').textContent = index >= 0 ? ordinal(index) : '+';
    }
  }

  function updateOrder() {
    order.replaceChildren();
    if (!selected.length) {
      const empty = document.createElement('li');
      empty.className = 'blog-empty';
      empty.textContent = '앨범에서 사진을 선택하세요.';
      order.append(empty);
    }
    selected.forEach(({ photo, caption }, index) => {
      const item = document.createElement('li');
      const heading = document.createElement('div');
      heading.className = 'blog-order-heading';
      const name = document.createElement('strong');
      name.textContent = `${ordinal(index)} · ${photo.title}`;
      heading.append(photoImage(photo), name);
      const controls = document.createElement('div');
      controls.className = 'blog-actions';
      const move = (offset, label) => {
        const button = action(label, () => {
          const destination = index + offset;
          [selected[index], selected[destination]] = [selected[destination], selected[index]];
          updateOrder();
          status.textContent = `${photo.title} 사진을 ${ordinal(destination)}번으로 옮겼습니다.`;
          const buttons = order.children[destination].querySelectorAll('button');
          const equivalent = buttons[offset < 0 ? 0 : 1];
          (equivalent.disabled ? buttons[offset < 0 ? 1 : 0] : equivalent).focus();
        });
        button.disabled = !selected[index + offset];
        return button;
      };
      const remove = action('제외', () => {
        selected.splice(index, 1);
        updateOrder();
        (order.children[Math.min(index, selected.length - 1)]?.querySelector('button:not(:disabled)')
          || albumSelect).focus();
      });
      controls.append(move(-1, '위로'), move(1, '아래로'), remove);
      const input = document.createElement('textarea');
      input.rows = 2;
      input.value = caption;
      input.setAttribute('aria-label', `${ordinal(index)} 사진 설명`);
      input.addEventListener('input', () => {
        selected[index].caption = input.value;
        updatePreview();
      });
      item.append(heading, controls, input);
      order.append(item);
    });
    updatePhotoButtons();
    updatePreview();
  }

  function renderPhotos() {
    photos.replaceChildren();
    const album = albums.find(({ id }) => id === albumSelect.value);
    if (!album?.photos.length) {
      photos.textContent = '이 앨범에 사진이 없습니다.';
      return;
    }
    for (const photo of album.photos) {
      const button = action('', () => {
        const index = selected.findIndex((entry) => entry.photo.id === photo.id);
        if (index < 0) selected.push({ photo, caption: photo.description || '' });
        else selected.splice(index, 1);
        updateOrder();
      });
      button.dataset.photo = photo.id;
      const label = document.createElement('span');
      label.textContent = photo.title;
      const badge = document.createElement('span');
      badge.className = 'blog-selection';
      badge.setAttribute('aria-hidden', 'true');
      button.append(photoImage(photo), label, badge);
      photos.append(button);
    }
    updatePhotoButtons();
  }

  function updateAlbums(nextAlbums, galleryAlbum) {
    albums = nextAlbums;
    const previous = albumSelect.value;
    albumSelect.replaceChildren(...albums.map(({ id, name }) => new Option(name, id)));
    albumSelect.value = albums.some(({ id }) => id === previous && !panel.hidden)
      ? previous : galleryAlbum;
    renderPhotos();
  }

  function syncRoute() {
    const isBlog = location.hash === '#blog';
    if (panel.hidden === !isBlog) return;
    panel.hidden = !isBlog;
    document.querySelector('.hero').hidden = isBlog;
    get('gallery').hidden = isBlog;
    if (isBlog) get('blogHeading').focus();
  }

  get('openBlog').addEventListener('click', () => { location.hash = 'blog'; });
  window.addEventListener('hashchange', syncRoute);
  albumSelect.addEventListener('change', renderPhotos);
  title.addEventListener('input', updatePreview);
  body.addEventListener('input', updatePreview);
  copyAll.addEventListener('click', async () => {
    try {
      await copyPost(post);
      status.textContent = '전체 글을 복사했습니다. 네이버 글쓰기 본문에 붙여넣으세요.';
    } catch {
      status.textContent = '서식 있는 글을 복사할 수 없습니다. 브라우저의 클립보드 지원 및 권한을 확인해 주세요.';
    }
  });

  updateOrder();
  syncRoute();
  return { updateAlbums };
}
