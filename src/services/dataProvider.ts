import type { LessonData, ManifestData, VocabEntry } from '../types/hanzi';

export interface DataSourceConfig {
  mode: 'repo' | 'custom-url';
  baseUrl: string;
}

export function getDefaultDataBaseUrl(): string {
  const base = import.meta.env.BASE_URL || './';
  return `${base.endsWith('/') ? base : `${base}/`}data`;
}

function joinUrl(baseUrl: string, relativePath: string): string {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const cleanRel = relativePath.replace(/^\/+/, '');
  return `${cleanBase}/${cleanRel}`;
}

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: 'no-cache' });
  if (!response.ok) {
    throw new Error(`Không thể tải dữ liệu (${response.status}) từ ${url}`);
  }
  return (await response.json()) as T;
}

export async function loadManifest(baseUrl: string): Promise<ManifestData> {
  return fetchJson<ManifestData>(joinUrl(baseUrl, 'manifest.json'));
}

export async function loadVocabulary(
  baseUrl: string,
  vocabularyFile = 'vocabulary.json'
): Promise<VocabEntry[]> {
  return fetchJson<VocabEntry[]>(joinUrl(baseUrl, vocabularyFile));
}

export async function loadLesson(baseUrl: string, lessonFile: string): Promise<LessonData> {
  const lesson = await fetchJson<LessonData>(joinUrl(baseUrl, lessonFile));
  return lesson;
}

export interface LessonValidationResult {
  valid: boolean;
  errors: string[];
  questionCount: number;
}

export function validateLessonPayload(
  raw: unknown,
  maxQuestions = 20
): LessonValidationResult {
  const errors: string[] = [];
  if (!raw || typeof raw !== 'object') {
    return { valid: false, errors: ['Tệp JSON không đúng định dạng đối tượng bài học.'], questionCount: 0 };
  }

  const candidate = raw as Partial<LessonData>;
  if (typeof candidate.lessonNumber !== 'number' || candidate.lessonNumber < 1) {
    errors.push('Thiếu trường lessonNumber hợp lệ (số nguyên dương).');
  }
  if (!candidate.id || typeof candidate.id !== 'string') {
    errors.push('Thiếu trường id (ví dụ: "lesson-06").');
  }
  if (!candidate.title || typeof candidate.title !== 'string') {
    errors.push('Thiếu tiêu đề bài học (title).');
  }

  const quizCount = Array.isArray(candidate.quizQuestions) ? candidate.quizQuestions.length : 0;
  const sentenceCount = Array.isArray(candidate.sentenceQuestions) ? candidate.sentenceQuestions.length : 0;
  const matchingCount = Array.isArray(candidate.matchingSets) ? candidate.matchingSets.length : 0;
  const readingCount = Array.isArray(candidate.readingPassage?.questions)
    ? candidate.readingPassage.questions.length
    : 0;
  const totalQuestions = quizCount + sentenceCount + matchingCount + readingCount;

  if (totalQuestions === 0) {
    errors.push(
      'Bài học cần có ít nhất một câu hỏi trong quizQuestions, sentenceQuestions, matchingSets hoặc readingPassage.'
    );
  }
  if (totalQuestions > maxQuestions) {
    errors.push(`Tổng số câu hỏi (${totalQuestions}) vượt quá giới hạn tối đa ${maxQuestions} câu/bài.`);
  }

  return {
    valid: errors.length === 0,
    errors,
    questionCount: totalQuestions,
  };
}

export function createLessonJsonTemplate(
  lessonNumber: number,
  lessonTitle: string,
  lessonVocab: VocabEntry[]
): LessonData {
  const sample1 = lessonVocab[0] || {
    hanzi: '你好',
    pinyin: 'nǐ hǎo',
    meaningVi: 'Xin chào',
  };
  const sample2 = lessonVocab[1] || {
    hanzi: '谢谢',
    pinyin: 'xièxie',
    meaningVi: 'Cảm ơn',
  };
  const sample3 = lessonVocab[2] || {
    hanzi: '再见',
    pinyin: 'zàijiàn',
    meaningVi: 'Tạm biệt',
  };
  const sample4 = lessonVocab[3] || {
    hanzi: '老师',
    pinyin: 'lǎoshī',
    meaningVi: 'Thầy giáo, cô giáo',
  };
  const sample5 = lessonVocab[4] || {
    hanzi: '请',
    pinyin: 'qǐng',
    meaningVi: 'Mời',
  };

  const padded = String(lessonNumber).padStart(2, '0');

  return {
    lessonNumber,
    id: `lesson-${padded}`,
    title: lessonTitle || `Bài ${lessonNumber}: Chủ đề mới`,
    subtitle: 'Mô tả ngắn gọn nội dung trọng tâm của bài học',
    grammarHighlights: [
      {
        pattern: `${sample1.hanzi} + ...`,
        explanation: 'Ghi chú ngắn gọn cấu trúc ngữ pháp chính của bài học.',
      },
    ],
    quizQuestions: [
      {
        id: `l${lessonNumber}-q1`,
        direction: 'hanzi-to-pinyin',
        prompt: sample1.hanzi,
        promptSub: 'Chọn phiên âm Pinyin đúng cho chữ Hán',
        options: [sample1.pinyin, sample2.pinyin, sample3.pinyin, sample4.pinyin],
        answer: sample1.pinyin,
        meaningVi: sample1.meaningVi,
        hanzi: sample1.hanzi,
        pinyin: sample1.pinyin,
      },
    ],
    sentenceQuestions: [
      {
        id: `l${lessonNumber}-s1`,
        contextVi: 'Ngữ cảnh tiếng Việt gợi ý cho câu có nhiều chỗ trống',
        segments: [
          { hanzi: sample1.hanzi, pinyin: sample1.pinyin, isBlank: true, blankIndex: 0 },
          { hanzi: '，', pinyin: '' },
          { hanzi: sample2.hanzi, pinyin: sample2.pinyin, isBlank: true, blankIndex: 1 },
          { hanzi: '。', pinyin: '' },
        ],
        options: [
          { hanzi: sample1.hanzi, pinyin: sample1.pinyin },
          { hanzi: sample2.hanzi, pinyin: sample2.pinyin },
          { hanzi: sample3.hanzi, pinyin: sample3.pinyin },
          { hanzi: sample4.hanzi, pinyin: sample4.pinyin },
        ],
        answerHanzi: sample1.hanzi,
        answerPinyin: sample1.pinyin,
        acceptedInputs: [sample1.hanzi, sample1.pinyin],
        blanks: [
          {
            index: 0,
            answerHanzi: sample1.hanzi,
            answerPinyin: sample1.pinyin,
            acceptedInputs: [sample1.hanzi, sample1.pinyin],
            options: [
              { hanzi: sample1.hanzi, pinyin: sample1.pinyin },
              { hanzi: sample3.hanzi, pinyin: sample3.pinyin },
              { hanzi: sample4.hanzi, pinyin: sample4.pinyin },
              { hanzi: sample5.hanzi, pinyin: sample5.pinyin },
            ],
          },
          {
            index: 1,
            answerHanzi: sample2.hanzi,
            answerPinyin: sample2.pinyin,
            acceptedInputs: [sample2.hanzi, sample2.pinyin],
            options: [
              { hanzi: sample2.hanzi, pinyin: sample2.pinyin },
              { hanzi: sample3.hanzi, pinyin: sample3.pinyin },
              { hanzi: sample4.hanzi, pinyin: sample4.pinyin },
              { hanzi: sample5.hanzi, pinyin: sample5.pinyin },
            ],
          },
        ],
        translationVi: 'Bản dịch đầy đủ của câu hoàn chỉnh.',
        noteVi: 'Giải thích ngắn vì sao chọn từng từ.',
      },
    ],
    matchingSets: [
      {
        id: `l${lessonNumber}-m1`,
        title: 'Lượt 1: Từ vựng trọng tâm',
        pairs: [sample1, sample2, sample3, sample4, sample5].map((w, idx) => ({
          id: `p${idx + 1}`,
          hanzi: w.hanzi,
          pinyin: w.pinyin,
          meaningVi: w.meaningVi,
        })),
      },
    ],
    speakingSentences: [
      {
        id: `l${lessonNumber}-sp1`,
        segments: [
          { hanzi: sample1.hanzi, pinyin: sample1.pinyin },
          { hanzi: '，', pinyin: '' },
          { hanzi: sample2.hanzi, pinyin: sample2.pinyin },
          { hanzi: '。', pinyin: '' },
        ],
        translationVi: `${sample1.meaningVi}, ${sample2.meaningVi}.`,
        focusTipVi: `Chú ý phát âm rõ thanh điệu của "${sample1.hanzi}" (${sample1.pinyin}) và "${sample2.hanzi}" (${sample2.pinyin}).`,
      },
    ],
    readingPassage: {
      title: `Đoạn hội thoại Bài ${lessonNumber}`,
      type: 'dialogue',
      lines: [
        {
          speaker: 'A',
          segments: [
            { hanzi: sample1.hanzi, pinyin: sample1.pinyin },
            { hanzi: '！', pinyin: '' },
          ],
          translationVi: `${sample1.meaningVi}!`,
        },
        {
          speaker: 'B',
          segments: [
            { hanzi: sample2.hanzi, pinyin: sample2.pinyin },
            { hanzi: '，', pinyin: '' },
            { hanzi: sample3.hanzi, pinyin: sample3.pinyin },
            { hanzi: '！', pinyin: '' },
          ],
          translationVi: `${sample2.meaningVi}, ${sample3.meaningVi}!`,
        },
      ],
      questions: [
        {
          id: `l${lessonNumber}-r1`,
          question: 'Người A nói gì với người B?',
          options: [sample1.meaningVi, sample2.meaningVi, sample3.meaningVi, sample4.meaningVi],
          answer: sample1.meaningVi,
          explanation: `Câu mở đầu dùng "${sample1.hanzi}" (${sample1.meaningVi}).`,
        },
      ],
    },
  };
}
