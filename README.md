# Google Drive Photo Story

구글 드라이브의 공개 폴더에 사진을 넣으면 사진별 한국어 제목·설명을 생성하고, 사진과 설명을 함께 보여 주는 정적 갤러리를 GitHub Pages에 배포합니다.

## 동작 방식

1. 배포된 화면은 브라우저용 Drive API 키가 설정되어 있으면 처음 열 때와 `사진 새로고침` 버튼을 누를 때 Drive를 조회합니다.
2. GitHub Actions도 15분마다(또는 수동으로) 지정한 드라이브 폴더를 조회합니다.
3. `OPENAI_API_KEY`가 있으면 새 사진과 수정된 사진을 비전 모델로 분석합니다. 키가 없으면 파일명을 바탕으로 기본 설명을 만듭니다.
4. 긴 변 1920px로 리사이즈한 사진과 제목·설명·대체 텍스트가 포함된 정적 사이트를 `dist/`에 만듭니다.
5. GitHub Pages에 배포합니다. 같은 사진의 설명은 Actions 캐시에서 재사용합니다.

폴더가 비어 있어도 배포는 정상적으로 완료되며, 사이트에는 사진을 기다리는 안내 화면이 표시됩니다.

지정 폴더 바로 아래에 하위 폴더가 있으면 각 폴더가 앨범 탭으로 표시됩니다. 루트에 직접 들어 있는 사진은 `기본 사진` 탭으로 묶습니다. 현재는 1단계 하위 폴더까지 지원합니다.

> GitHub Pages는 공개 웹사이트입니다. 배포된 사진은 드라이브 공유를 나중에 해제해도 Pages에 남아 있으므로 공개해도 되는 사진만 사용하세요.
> `OPENAI_API_KEY`를 설정하면 설명 생성을 위해 사진 데이터가 OpenAI API로 전송됩니다. 업로드 전에 사진 제공자의 동의와 조직의 개인정보 처리 기준을 확인하세요.

## 1. Google Drive 준비

1. 사진 폴더를 만들고 **링크가 있는 모든 사용자 — 뷰어**로 공유합니다.
2. [Google Cloud Console](https://console.cloud.google.com/)에서 Google Drive API를 사용 설정합니다.
3. API 키를 만듭니다. API 제한은 **Google Drive API만** 허용하세요. GitHub-hosted runner의 IP가 고정되지 않으므로 IP 제한은 사용할 수 없습니다.
4. 폴더 공유 링크를 복사합니다. `resourcekey`가 포함된 링크도 지원합니다.

지원 형식은 JPEG, PNG, WebP, 비애니메이션 GIF입니다. 표시 순서는 파일명의 자연 정렬 순서입니다(`2.jpg`가 `10.jpg`보다 먼저).

## 2. GitHub 저장소 설정

이 프로젝트를 GitHub 저장소의 `main` 브랜치에 올리고, 아래 값을 등록합니다.

### Actions secrets

`Settings → Secrets and variables → Actions → Secrets`

| 이름 | 필수 | 값 |
|---|---:|---|
| `DRIVE_API_KEY` | 예 | Google Drive API 키 |
| `OPENAI_API_KEY` | 아니요 | 사진을 직접 분석해 설명을 생성할 때 사용하는 OpenAI API 키 |

### Actions variables

`Settings → Secrets and variables → Actions → Variables`

| 이름 | 필수 | 값 |
|---|---:|---|
| `FOR_SUNI_DRIVE_FOLDER` | 예 | 드라이브 폴더 공유 링크 또는 폴더 ID |
| `DRIVE_BROWSER_API_KEY` | 권장 | 배포 화면의 `사진 새로고침` 기능에 사용할 브라우저 제한 API 키 |
| `GALLERY_TITLE` | 아니요 | 사이트 제목 (기본 `우리의 장면들`) |
| `GALLERY_INTRO` | 아니요 | 첫 화면 소개 문구 |
| `OPENAI_MODEL` | 아니요 | 비전 모델 (기본 `gpt-6.3-astra`) |

`Settings → Pages → Build and deployment → Source`를 **GitHub Actions**로 지정합니다. 그다음 Actions 탭의 **Drive photos to GitHub Pages**를 한 번 수동 실행합니다.

예약 실행은 정확히 15분마다 시작된다고 보장되지는 않습니다. `DRIVE_BROWSER_API_KEY`를 사용하지 않는 경우 사진 추가 직후 반영하려면 워크플로를 수동 실행하세요.

### 사진을 재배포 없이 바로 반영하기

Google Cloud에서 별도의 브라우저용 API 키를 만들고 애플리케이션 제한을 **웹사이트**로 설정합니다. 허용 주소는 `https://apffjfjd.github.io/*`, API 제한은 **Google Drive API**만 지정합니다. 이 키를 Actions Variable `DRIVE_BROWSER_API_KEY`로 등록한 뒤 한 번 배포하면, 이후에는 화면을 열 때 한 번 Drive를 확인하고 `사진 새로고침` 버튼을 누를 때만 다시 조회합니다. 새 사진과 하위 폴더는 파일명 기반 설명으로 즉시 나타나고 다음 Actions 배포 후 AI 설명으로 교체됩니다.

브라우저용 키는 배포된 HTML에 포함되므로 비밀값이 아닙니다. 기존 `DRIVE_API_KEY`를 재사용하지 말고, 반드시 별도 키에 HTTP 리퍼러 및 API 제한을 적용하세요.

## 3. 로컬 실행

Node.js 22 이상이 필요하며 외부 npm 패키지는 없습니다.

```bash
npm test
DRIVE_API_KEY=... FOR_SUNI_DRIVE_FOLDER='https://drive.google.com/drive/folders/...' npm run build
npm run preview
```

미리보기 주소는 `http://127.0.0.1:3000`입니다. `OPENAI_API_KEY`를 추가하면 사진을 분석하며 새 사진마다 모델 사용 비용이 발생합니다.

## 보안과 운영 참고

- API 키는 정적 사이트에 포함되지 않고 Actions 실행 중에만 사용됩니다.
- `OPENAI_API_KEY`가 없으면 기존에 캐시된 AI 설명을 우선 재사용하고, 캐시가 없는 사진은 파일명 기반의 기본 설명을 사용합니다.
- 프롬프트는 사진에서 보이는 사실만 쓰고 인물의 신원·관계·정확한 장소를 추측하지 않도록 제한합니다.
- 사진이 수정되면 Drive의 `modifiedTime`이 달라져 설명을 다시 생성합니다.
- 사진 다운로드는 1920px 리사이즈 이미지, Drive 썸네일, 원본 순서로 폴백합니다.
- 설명 생성이 실패하면 불완전한 사이트를 배포하지 않고 작업을 실패시킵니다. 일시 오류는 세 번 재시도합니다.
- 드라이브 사진을 지우면 다음 빌드에서 Pages 결과물에서도 사라집니다.
