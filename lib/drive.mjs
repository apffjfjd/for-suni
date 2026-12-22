const FOLDER_ID_RE = /^[A-Za-z0-9_-]{10,}$/;

export function parseFolderInput(input) {
  const value = String(input || '').trim();
  if (FOLDER_ID_RE.test(value)) return { id: value, resourceKey: '' };
  try {
    const url = new URL(value);
    const pathMatch = url.pathname.match(/\/folders\/([A-Za-z0-9_-]+)/);
    const id = pathMatch?.[1] || url.searchParams.get('id');
    if (!id || !FOLDER_ID_RE.test(id)) return null;
    return { id, resourceKey: url.searchParams.get('resourcekey') || '' };
  } catch {
    return null;
  }
}

export function sortDriveFiles(files) {
  return [...files].sort((a, b) =>
    a.name.localeCompare(b.name, 'ko', { numeric: true, sensitivity: 'base' }) ||
    a.id.localeCompare(b.id),
  );
}

function resourceHeaders(folder) {
  return folder.resourceKey
    ? { 'X-Goog-Drive-Resource-Keys': `${folder.id}/${folder.resourceKey}` }
    : {};
}

async function listChildren({ apiKey, folder, mimeQuery, fetchImpl = fetch }) {
  const files = [];
  let pageToken = '';
  do {
    const params = new URLSearchParams({
      q: `'${folder.id}' in parents and trashed = false and ${mimeQuery}`,
      fields: 'nextPageToken,files(id,name,mimeType,modifiedTime,size,resourceKey,thumbnailLink)',
      pageSize: '1000',
      key: apiKey,
    });
    if (pageToken) params.set('pageToken', pageToken);
    const response = await fetchImpl(`https://www.googleapis.com/drive/v3/files?${params}`, {
      headers: resourceHeaders(folder),
    });
    if (!response.ok) throw new Error(`Drive file list failed (${response.status}): ${await response.text()}`);
    const body = await response.json();
    files.push(...(body.files || []).filter((file) => !file.name.startsWith('.')));
    pageToken = body.nextPageToken || '';
  } while (pageToken);
  return sortDriveFiles(files);
}

export function listImages(options) {
  return listChildren({ ...options, mimeQuery: "mimeType contains 'image/'" });
}

export function listFolders(options) {
  return listChildren({ ...options, mimeQuery: "mimeType = 'application/vnd.google-apps.folder'" });
}

export async function downloadImage({ apiKey, folder, file, fetchImpl = fetch }) {
  const headers = file.resourceKey
    ? { 'X-Goog-Drive-Resource-Keys': `${file.id}/${file.resourceKey}` }
    : resourceHeaders(folder);
  const candidates = [
    { url: `https://lh3.googleusercontent.com/d/${encodeURIComponent(file.id)}=s1920`, headers: {} },
    ...(file.thumbnailLink ? [{ url: file.thumbnailLink.replace(/=s\d+(-c)?$/, '') + '=s1920', headers }] : []),
    { url: `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}?alt=media&key=${encodeURIComponent(apiKey)}`, headers },
  ];
  const failures = [];
  for (const candidate of candidates) {
    try {
      const response = await fetchImpl(candidate.url, { headers: candidate.headers });
      const contentType = (response.headers.get('content-type') || '').split(';')[0];
      if (response.ok && contentType.startsWith('image/')) {
        return { bytes: Buffer.from(await response.arrayBuffer()), contentType };
      }
      failures.push(`${response.status} ${contentType || 'unknown type'}`);
    } catch (error) {
      failures.push(error.message);
    }
  }
  throw new Error(`Drive image download failed for ${file.name}: ${failures.join(' / ')}`);
}
