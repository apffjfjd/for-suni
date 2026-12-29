export function safeJsonForHtml(value) {
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/-->/g, '--\\u003e');
}

export function renderHtml({ title, intro, albums = [], liveConfig = null, version = '' }) {
  const client = version ? './' + encodeURIComponent(version) : '.';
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
  <link rel="stylesheet" href="${client}/style.css">
</head>
<body>
  <header class="hero">
    <p class="eyebrow">블로그 글쓰기 자동화 도구</p>
    <h1>${escapeHtml(title)}</h1>
    <p class="intro">${escapeHtml(intro)}</p>
    <p class="count">${photoCount}개의 장면 · ${albums.length}개의 앨범</p>
    <button id="refreshDrive" class="refresh-button" type="button" ${liveConfig ? '' : 'hidden'}>사진 새로고침</button>
    <button id="openBlog" class="refresh-button blog-entry" type="button">블로그 글 준비</button>
  </header>
  <main id="gallery" class="gallery" aria-label="앨범 피드">${photoCount ? '' : `
    <section class="empty-state" role="status">
      <p class="empty-mark" aria-hidden="true">○</p>
      <h2>아직 등록된 사진이 없습니다</h2>
      <p>구글 드라이브 폴더에 사진을 추가하면 이곳에 이야기가 펼쳐집니다.</p>
    </section>`}</main>
  <dialog id="reader" aria-labelledby="readerTitle">
    <form method="dialog"><button class="refresh-button" autofocus>← 목록으로</button></form>
    <h2 id="readerTitle"></h2>
    <p id="readerBody"></p>
    <div id="readerPhoto"></div>
  </dialog>
  <section id="blog" class="blog" hidden aria-labelledby="blogHeading">
    <header class="blog-header">
      <div><a href="#" class="blog-back">← 갤러리</a><h2 id="blogHeading" tabindex="-1">블로그 글 준비</h2></div>
      <p>사진을 고르고 순서를 정한 뒤, 사진이 포함된 글을 통째로 복사하세요.</p>
    </header>
    <div class="blog-layout">
      <section class="blog-card" aria-labelledby="blogAlbumHeading">
        <h3 id="blogAlbumHeading">앨범 사진</h3>
        <label for="blogAlbum">앨범</label>
        <select id="blogAlbum"></select>
        <div id="blogPhotos" class="blog-photos"></div>
      </section>
      <section class="blog-card" aria-labelledby="blogOrderHeading">
        <h3 id="blogOrderHeading">사진 순서와 설명</h3>
        <ol id="blogOrder" class="blog-order"></ol>
      </section>
      <section class="blog-card blog-writing" aria-labelledby="blogWritingHeading">
        <h3 id="blogWritingHeading">글 초안</h3>
        <label for="blogTitle">제목</label>
        <input id="blogTitle" placeholder="글 제목을 입력하세요">
        <label for="blogBody">본문</label>
        <textarea id="blogBody" rows="5" placeholder="사진과 함께 남기고 싶은 이야기를 써보세요"></textarea>
      </section>
      <section class="blog-card blog-writing" aria-labelledby="blogPreviewHeading">
        <div class="blog-preview-heading">
          <h3 id="blogPreviewHeading">전체 글 미리보기</h3>
          <button type="button" id="blogCopyAll" disabled>사진 포함 전체 글 복사</button>
        </div>
        <div id="blogPreview" class="blog-preview"></div>
      </section>
    </div>
    <p id="blogStatus" class="blog-status" role="status" aria-live="polite"></p>
  </section>
  <footer>마지막 업데이트 <time>${escapeHtml(new Date().toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' }))}</time></footer>
  <script id="gallery-data" type="application/json">${safeJsonForHtml(albums)}</script>
  <script id="drive-live-config" type="application/json">${safeJsonForHtml(liveConfig)}</script>
  <script type="module" src="${client}/app.js"></script>
</body>
</html>`;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

const escapeAttribute = escapeHtml;
