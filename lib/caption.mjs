export const CAPTION_PROMPT_VERSION = 1;

export function captionFromFilename(filename) {
  const base = String(filename || '')
    .replace(/\.[^.]+$/, '')
    .replace(/^\d+[\s_.-]*/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const title = base || '소중한 순간';
  return {
    title,
    description: `${title}에 담긴 소중한 순간입니다.`,
    alt: `${title} 사진`,
  };
}

const CAPTION_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    title: { type: 'string', minLength: 1, maxLength: 60 },
    description: { type: 'string', minLength: 1, maxLength: 300 },
    alt: { type: 'string', minLength: 1, maxLength: 180 },
  },
  required: ['title', 'description', 'alt'],
};

export function extractOutputText(response) {
  for (const item of response.output || []) {
    if (item.type !== 'message') continue;
    for (const part of item.content || []) {
      if (part.type === 'output_text' && part.text) return part.text;
    }
  }
  throw new Error('OpenAI response did not contain output_text');
}

export async function captionImage({ apiKey, model, bytes, contentType, filename, fetchImpl = fetch }) {
  const body = {
    model,
    input: [{
      role: 'user',
      content: [
        {
          type: 'input_text',
          text: [
            '이 사진을 한국어 웹 갤러리에 소개해 주세요.',
            '눈에 보이는 사실만 자연스럽고 따뜻한 문체로 작성하세요.',
            '실제 신원, 관계, 정확한 장소나 행사명은 추측하지 마세요.',
            'description은 1~2문장, alt는 스크린 리더용 객관적 묘사로 작성하세요.',
            `파일명: ${filename}`,
          ].join('\n'),
        },
        {
          type: 'input_image',
          image_url: `data:${contentType};base64,${bytes.toString('base64')}`,
          detail: 'auto',
        },
      ],
    }],
    text: {
      format: {
        type: 'json_schema',
        name: 'photo_caption',
        strict: true,
        schema: CAPTION_SCHEMA,
      },
    },
  };
  const response = await fetchImpl('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`OpenAI caption request failed (${response.status}): ${await response.text()}`);
  return JSON.parse(extractOutputText(await response.json()));
}
