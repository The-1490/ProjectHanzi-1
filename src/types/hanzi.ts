export interface VocabEntry {
  id: string;
  group: string;
  hanzi: string;
  pinyin: string;
  posRaw: string;
  posVi: string;
  lesson: number;
  lessons: number[];
  meaningVi: string;
}

export interface ManifestLessonItem {
  lessonNumber: number;
  id: string;
  title: string;
  subtitle: string;
  file: string;
  status: 'ready' | 'planned';
  wordCount: number;
  questionCount: number;
}

export interface ManifestData {
  appName: string;
  textbook: string;
  version: string;
  maxQuestionsPerLesson: number;
  repositories: {
    github: string;
    googleDrive: string;
  };
  vocabularyFile: string;
  lessons: ManifestLessonItem[];
}

export interface GrammarHighlight {
  pattern: string;
  explanation: string;
}

export type QuizDirection =
  | 'hanzi-to-pinyin'
  | 'hanzi-to-meaning'
  | 'meaning-to-hanzi'
  | 'pinyin-to-hanzi';

export interface QuizQuestion {
  id: string;
  direction: QuizDirection;
  prompt: string;
  promptSub: string;
  options: string[];
  answer: string;
  meaningVi: string;
  hanzi: string;
  pinyin: string;
}

export interface SentenceSegment {
  hanzi: string;
  pinyin: string;
  isBlank?: boolean;
  blankIndex?: number;
}

export interface SentenceOption {
  hanzi: string;
  pinyin: string;
}

export interface SentenceBlank {
  index: number;
  answerHanzi: string;
  answerPinyin: string;
  acceptedInputs: string[];
  options: SentenceOption[];
}

export interface SentenceQuestion {
  id: string;
  contextVi: string;
  segments: SentenceSegment[];
  blanks?: SentenceBlank[];
  options: SentenceOption[];
  answerHanzi: string;
  answerPinyin: string;
  acceptedInputs: string[];
  translationVi: string;
  noteVi: string;
}

export interface MatchingPair {
  id: string;
  hanzi: string;
  pinyin: string;
  meaningVi: string;
}

export interface MatchingSet {
  id: string;
  title: string;
  pairs: MatchingPair[];
}

export interface SpeakingSentence {
  id: string;
  segments: SentenceSegment[];
  translationVi: string;
  focusTipVi: string;
}

export interface ReadingLine {
  speaker: string;
  segments: SentenceSegment[];
  translationVi: string;
}

export interface ReadingQuestion {
  id: string;
  question: string;
  options: string[];
  answer: string;
  explanation: string;
}

export interface ReadingPassage {
  title: string;
  type: 'dialogue' | 'narrative';
  lines: ReadingLine[];
  questions: ReadingQuestion[];
}

export interface LessonData {
  lessonNumber: number;
  id: string;
  title: string;
  subtitle: string;
  grammarHighlights: GrammarHighlight[];
  quizQuestions: QuizQuestion[];
  sentenceQuestions: SentenceQuestion[];
  matchingSets: MatchingSet[];
  speakingSentences?: SpeakingSentence[];
  readingPassage?: ReadingPassage;
}

export type PracticeMode =
  | 'flashcards'
  | 'quiz'
  | 'audio-hanzi'
  | 'sentence'
  | 'matching'
  | 'speaking-writing'
  | 'reading'
  | 'exam';

export type FlashcardFaceMode = 'hanzi-first' | 'pinyin-first' | 'meaning-first';

export type AnswerOrderMode = 'shuffle' | 'default-a';

export interface LessonSessionSummary {
  lessonId: string;
  mode: PracticeMode;
  correct: number;
  total: number;
  completedAt: string;
}
