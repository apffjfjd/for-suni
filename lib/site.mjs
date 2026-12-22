export function safeJsonForHtml(value) {
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/-->/g, '--\\u003e');
}

export function renderHtml({ title, intro, albums = [], liveConfig = null }) {
  const photoCount = albums.reduce((sum, album) => sum + album.photos.length, 0);
  return `<!doctype html>
<html lang="ko">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="description" content="${escapeAttribute(intro)}">
  <title>${escapeHtml(title)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Gowun+Batang:wght@400;700&family=SUIT:wght@400;600&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="./style.css">
</head>
<body>
  <header class="hero">
    <p class="eyebrow">PHOTO ESSAY</p>
    <h1>${escapeHtml(title)}</h1>
    <p class="intro">${escapeHtml(intro)}</p>
    <p class="count">${photoCount}개의 장면 · ${albums.length}개의 앨범</p>
    <button id="refreshDrive" class="refresh-button" type="button" ${liveConfig ? '' : 'hidden'}>사진 새로고침</button>
  </header>
  <nav id="albumTabs" class="album-tabs" aria-label="사진 앨범"></nav>
  <main id="gallery" class="gallery" aria-label="사진 갤러리">${photoCount ? '' : `
    <section class="empty-state" role="status">
      <p class="empty-mark" aria-hidden="true">○</p>
      <h2>아직 등록된 사진이 없습니다</h2>
      <p>구글 드라이브 폴더에 사진을 추가하면 이곳에 이야기가 펼쳐집니다.</p>
    </section>`}</main>
  <footer>마지막 업데이트 <time>${escapeHtml(new Date().toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' }))}</time></footer>
  <script id="gallery-data" type="application/json">${safeJsonForHtml(albums)}</script>
  <script id="drive-live-config" type="application/json">${safeJsonForHtml(liveConfig)}</script>
  <script type="module" src="./app.js"></script>
</body>
</html>`;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

const escapeAttribute = escapeHtml;
