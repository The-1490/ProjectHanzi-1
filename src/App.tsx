import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  BookOpenText,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  Headphones,
  Layers,
  Link2,
  ListChecks,
  Lock,
  Mic,
} from 'lucide-react';
import type {
  AnswerOrderMode,
  LessonData,
  LessonSessionSummary,
  ManifestData,
  PracticeMode,
  VocabEntry,
} from './types/hanzi';
import {
  getDefaultDataBaseUrl,
  loadLesson,
  loadManifest,
  loadVocabulary,
} from './services/dataProvider';
import { preloadAudioIndex, stopChineseSpeech } from './utils/speech';
import { activeProgressAdapter } from './services/progressAdapter';
import { FlashcardDeck } from './components/practice/FlashcardDeck';
import { VocabQuizModule } from './components/practice/VocabQuizModule';
import { AudioHanziModule } from './components/practice/AudioHanziModule';
import { SentenceCompletionModule } from './components/practice/SentenceCompletionModule';
import { WordMatchingModule } from './components/practice/WordMatchingModule';
import { SpeakingWritingModule } from './components/practice/SpeakingWritingModule';
import { ReadingComprehensionModule } from './components/practice/ReadingComprehensionModule';
import { LessonExamModule } from './components/practice/LessonExamModule';
import { VocabularyBank } from './components/VocabularyBank';
import { DataExtensibilityPanel } from './components/DataExtensibilityPanel';

const MODE_LABELS_VI: Record<PracticeMode, string> = {
  flashcards: 'Flashcard',
  quiz: 'Trắc nghiệm',
  'audio-hanzi': 'Chọn Hán tự',
  sentence: 'Hoàn chỉnh câu',
  matching: 'Nối từ',
  'speaking-writing': 'Nói & Viết',
  reading: 'Đọc hiểu',
  exam: 'Đề tổng hợp',
};

export default function App() {
  const [dataBaseUrl, setDataBaseUrl] = useState<string>(() => getDefaultDataBaseUrl());
  const [manifest, setManifest] = useState<ManifestData | null>(null);
  const [vocabulary, setVocabulary] = useState<VocabEntry[]>([]);
  const [lessonsCache, setLessonsCache] = useState<Record<string, LessonData>>({});
  const [customLessons, setCustomLessons] = useState<Record<string, LessonData>>({});

  const [activeLessonId, setActiveLessonId] = useState<string>('lesson-01');
  const [activeMode, setActiveMode] = useState<PracticeMode>('flashcards');
  const [answerOrderMode, setAnswerOrderMode] = useState<AnswerOrderMode>('shuffle');
  const [showPlannedLessons, setShowPlannedLessons] = useState(false);

  const [masteredByLesson, setMasteredByLesson] = useState<Record<number, string[]>>({});
  const [sessionSummaries, setSessionSummaries] = useState<LessonSessionSummary[]>([]);

  const [isLoadingBoot, setIsLoadingBoot] = useState(true);
  const [isLoadingLesson, setIsLoadingLesson] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const bootstrapData = useCallback(async (baseUrl: string) => {
    setIsLoadingBoot(true);
    setErrorMessage(null);
    try {
      const [m, v] = await Promise.all([
        loadManifest(baseUrl),
        loadVocabulary(baseUrl),
        preloadAudioIndex(baseUrl),
      ]);
      setManifest(m);
      setVocabulary(v);
      setLessonsCache({});
      const firstReady = m.lessons.find((l) => l.status === 'ready');
      if (firstReady) {
        setActiveLessonId(firstReady.id);
        const firstLessonData = await loadLesson(baseUrl, firstReady.file);
        setLessonsCache({ [firstReady.id]: firstLessonData });
      }
      setDataBaseUrl(baseUrl);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Không thể tải dữ liệu bài học. Vui lòng thử tải lại trang.'
      );
      throw err;
    } finally {
      setIsLoadingBoot(false);
    }
  }, []);

  useEffect(() => {
    bootstrapData(getDefaultDataBaseUrl()).catch(() => {
      // Error state already captured
    });
  }, [bootstrapData]);

  const selectLesson = useCallback(
    async (lessonId: string) => {
      stopChineseSpeech();
      setActiveLessonId(lessonId);
      if (customLessons[lessonId] || lessonsCache[lessonId] || !manifest) return;
      const meta = manifest.lessons.find((l) => l.id === lessonId);
      if (!meta || meta.status !== 'ready') return;

      setIsLoadingLesson(true);
      setErrorMessage(null);
      try {
        const data = await loadLesson(dataBaseUrl, meta.file);
        setLessonsCache((prev) => ({ ...prev, [lessonId]: data }));
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : `Không thể tải dữ liệu ${meta.title}.`
        );
      } finally {
        setIsLoadingLesson(false);
      }
    },
    [customLessons, lessonsCache, manifest, dataBaseUrl]
  );

  const activeLesson: LessonData | null =
    customLessons[activeLessonId] ?? lessonsCache[activeLessonId] ?? null;

  const activeLessonVocab = useMemo(() => {
    if (!activeLesson) return [];
    return vocabulary.filter((w) => w.lessons.includes(activeLesson.lessonNumber));
  }, [vocabulary, activeLesson]);

  const handleToggleMastered = async (vocabId: string, mastered: boolean) => {
    if (!activeLesson) return;
    await activeProgressAdapter.setVocabMastered(activeLesson.lessonNumber, vocabId, mastered);
    const updated = await activeProgressAdapter.getMasteredVocabIds(activeLesson.lessonNumber);
    setMasteredByLesson((prev) => ({ ...prev, [activeLesson.lessonNumber]: updated }));
  };

  const handleRecordSummary = async (mode: PracticeMode, correct: number, total: number) => {
    if (!activeLesson) return;
    const summary: LessonSessionSummary = {
      lessonId: activeLesson.id,
      mode,
      correct,
      total,
      completedAt: new Date().toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
      }),
    };
    await activeProgressAdapter.recordSessionSummary(summary);
    const all = await activeProgressAdapter.getSessionSummaries();
    setSessionSummaries(all);
  };

  const handleImportCustomLesson = (lesson: LessonData) => {
    setCustomLessons((prev) => ({ ...prev, [lesson.id]: lesson }));
    setActiveLessonId(lesson.id);
    setActiveMode('flashcards');
    const stageEl = document.getElementById('practice');
    stageEl?.scrollIntoView({ behavior: 'smooth' });
  };

  const readyLessons = useMemo(
    () => manifest?.lessons.filter((l) => l.status === 'ready') ?? [],
    [manifest]
  );
  const plannedLessons = useMemo(
    () => manifest?.lessons.filter((l) => l.status === 'planned') ?? [],
    [manifest]
  );
  const importedExtraLessons = useMemo(
    () =>
      Object.values(customLessons).filter(
        (cl) => !readyLessons.some((rl) => rl.id === cl.id)
      ),
    [customLessons, readyLessons]
  );

  const practiceTabs: { id: PracticeMode; label: string; icon: typeof Layers }[] = [
    { id: 'flashcards', label: 'Flashcard', icon: Layers },
    { id: 'quiz', label: 'Trắc nghiệm', icon: ListChecks },
    { id: 'audio-hanzi', label: 'Chọn Hán tự - Phát âm', icon: Headphones },
    { id: 'sentence', label: 'Hoàn chỉnh câu', icon: FileText },
    { id: 'matching', label: 'Nối từ', icon: Link2 },
    { id: 'speaking-writing', label: 'Nói & Viết từ khóa', icon: Mic },
    { id: 'reading', label: 'Đọc hiểu', icon: BookOpenText },
    { id: 'exam', label: 'Đề tổng hợp', icon: ClipboardCheck },
  ];

  const activeLessonNumber = activeLesson?.lessonNumber ?? 1;
  const activeTotalQuestions = activeLesson
    ? activeLesson.quizQuestions.length +
      activeLesson.sentenceQuestions.length +
      activeLesson.matchingSets.length +
      (activeLesson.readingPassage?.questions.length ?? 0)
    : 19;

  return (
    <div id="top" className="min-h-screen flex flex-col bg-[#FAFAF9] text-[#1C1917]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-[#FAFAF9]/95 backdrop-blur-xs border-b border-[#E7E5E4]">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="text-lg font-bold tracking-tight text-[#1C1917] whitespace-nowrap shrink-0"
          >
            ProjectHanzi
          </a>

          <nav
            aria-label="Điều hướng chính"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#57534E]"
          >
            <a
              href="#practice"
              className="hover:text-[#1C1917] transition-colors whitespace-nowrap shrink-0"
            >
              Luyện tập
            </a>
            <a
              href="#grammar"
              className="hover:text-[#1C1917] transition-colors whitespace-nowrap shrink-0"
            >
              Ngữ pháp
            </a>
            <a
              href="#vocab"
              className="hover:text-[#1C1917] transition-colors whitespace-nowrap shrink-0"
            >
              Từ vựng
            </a>
            <a
              href="#extensibility"
              className="hover:text-[#1C1917] transition-colors whitespace-nowrap shrink-0"
            >
              Mở rộng
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => {
                setActiveMode('exam');
                document.getElementById('practice')?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="px-4 py-2 text-xs sm:text-sm font-medium text-white bg-[#B91C1C] hover:bg-[#991B1B] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Làm đề Bài {activeLessonNumber}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1320px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-12">
        {/* Clean Editorial Intro */}
        <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-8 border-b border-[#E7E5E4]">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-[#B91C1C]">
              Giáo trình Luyện nói tiếng Trung Quốc cấp tốc — Tập 1
            </p>
            <h1 className="mt-2 text-3xl sm:text-4xl font-bold tracking-tight text-[#1C1917] [text-wrap:balance]">
              Luyện tập Hán tự, Phát âm, Đọc hiểu &amp; Hoàn chỉnh câu (Bài 1–15)
            </h1>
            <p className="mt-3 text-base text-[#57534E] leading-relaxed">
              Trọn bộ 15 bài học tương tác với Flashcard, trắc nghiệm đảo đáp án, chọn Hán tự theo phát âm, điền câu nhiều chỗ trống, nối từ, luyện nói cả câu — viết từ khóa và đọc hiểu văn bản theo bảng từ vựng chuẩn.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-[#57534E] tabular-nums shrink-0">
            <span>
              <strong className="text-[#1C1917]">{readyLessons.length}</strong> bài học sẵn sàng
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="text-[#1C1917]">{vocabulary.length || 432}</strong> từ vựng chuẩn
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="text-[#1C1917]">≤ {manifest?.maxQuestionsPerLesson ?? 20}</strong> câu/bài
            </span>
          </div>
        </section>

        {/* Loading / Error states */}
        {isLoadingBoot ? (
          <div className="bg-white border border-[#E7E5E4] rounded-xl p-12 text-center text-sm text-[#57534E]">
            Đang tải danh sách bài học và bảng từ vựng...
          </div>
        ) : errorMessage && !manifest ? (
          <div className="bg-white border border-[#FECACA] rounded-xl p-8 text-center">
            <p className="text-base font-semibold text-[#991B1B]">Không thể tải dữ liệu bài học</p>
            <p className="mt-1.5 text-sm text-[#57534E]">{errorMessage}</p>
            <button
              type="button"
              onClick={() => bootstrapData(getDefaultDataBaseUrl())}
              className="mt-4 px-4 py-2 text-sm font-medium text-white bg-[#B91C1C] rounded-lg cursor-pointer"
            >
              Thử tải lại
            </button>
          </div>
        ) : (
          /* Two-Zone Educational Sandbox Workspace */
          <section id="practice" className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left Sidebar: Lesson Selector & Session Overview */}
            <aside className="lg:col-span-4 xl:col-span-3 space-y-6">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-sm font-semibold text-[#1C1917]">Danh sách bài học</h2>
                  <span className="text-xs text-[#78716C] tabular-nums">
                    Bài 1–{readyLessons.length || 15}
                  </span>
                </div>

                <div className="space-y-2 max-h-[560px] overflow-y-auto pr-1">
                  {readyLessons.map((item) => {
                    const isActive = item.id === activeLessonId;
                    const masteredCount = (masteredByLesson[item.lessonNumber] ?? []).length;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => selectLesson(item.id)}
                        className={`w-full text-left px-3.5 py-3 rounded-xl border transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-white border-[#B91C1C] ring-1 ring-[#B91C1C]/20'
                            : 'bg-white border-[#E7E5E4] hover:border-[#A8A29E]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`text-sm font-semibold leading-snug ${
                              isActive ? 'text-[#B91C1C]' : 'text-[#1C1917]'
                            }`}
                          >
                            {item.title}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-[#57534E] line-clamp-1">
                          {item.subtitle}
                        </p>
                        <div className="mt-1.5 text-xs text-[#78716C] tabular-nums flex items-center gap-2">
                          <span>{item.wordCount} từ</span>
                          <span aria-hidden="true">·</span>
                          <span>{item.questionCount} câu</span>
                          {masteredCount > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#047857] font-medium">
                                Đã nhớ {masteredCount}
                              </span>
                            </>
                          )}
                        </div>
                      </button>
                    );
                  })}

                  {/* User-imported custom preview lessons */}
                  {importedExtraLessons.map((lesson) => {
                    const isActive = lesson.id === activeLessonId;
                    const qCount =
                      lesson.quizQuestions.length +
                      lesson.sentenceQuestions.length +
                      lesson.matchingSets.length +
                      (lesson.readingPassage?.questions.length ?? 0);
                    return (
                      <button
                        key={lesson.id}
                        type="button"
                        onClick={() => selectLesson(lesson.id)}
                        className={`w-full text-left px-3.5 py-3 rounded-xl border transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-white border-[#B91C1C] ring-1 ring-[#B91C1C]/20'
                            : 'bg-white border-[#E7E5E4] hover:border-[#A8A29E]'
                        }`}
                      >
                        <span className="text-sm font-semibold text-[#1C1917] block">
                          {lesson.title}
                        </span>
                        <span className="mt-1 text-xs text-[#047857] block">
                          Tệp nạp thử · {qCount} câu hỏi
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Expandable Roadmap for Lessons 6-15 */}
                {plannedLessons.length > 0 && (
                  <div className="mt-4 pt-4 border-t border-[#E7E5E4]">
                    <button
                      type="button"
                      onClick={() => setShowPlannedLessons((v) => !v)}
                      className="w-full flex items-center justify-between text-xs font-medium text-[#57534E] hover:text-[#1C1917] py-1 cursor-pointer"
                    >
                      <span>Lộ trình mở rộng (Bài 6–15)</span>
                      <span>{showPlannedLessons ? 'Thu gọn' : 'Xem 10 bài'}</span>
                    </button>

                    {showPlannedLessons && (
                      <div className="mt-2.5 space-y-1.5">
                        {plannedLessons.map((pl) => (
                          <div
                            key={pl.id}
                            className="px-3 py-2 rounded-lg bg-[#F5F5F4]/80 flex items-center justify-between gap-2 text-xs text-[#78716C]"
                          >
                            <span className="truncate">{pl.title}</span>
                            <span className="inline-flex items-center gap-1 shrink-0 tabular-nums">
                              <Lock className="w-3 h-3" aria-hidden="true" />
                              {pl.wordCount} từ
                            </span>
                          </div>
                        ))}
                        <a
                          href="#extensibility"
                          className="block pt-1 text-xs font-medium text-[#B91C1C] hover:underline"
                        >
                          Xem hướng dẫn thêm file JSON Bài 6–15 →
                        </a>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Session-only activity log (in-memory, no persistence) */}
              {sessionSummaries.length > 0 && (
                <div className="pt-5 border-t border-[#E7E5E4]">
                  <h3 className="text-xs font-semibold text-[#57534E] mb-2.5">
                    Kết quả trong phiên hiện tại
                  </h3>
                  <div className="space-y-2">
                    {sessionSummaries.slice(0, 4).map((s, idx) => (
                      <div
                        key={`${s.lessonId}-${s.mode}-${idx}`}
                        className="flex items-center justify-between gap-2 text-xs text-[#57534E] tabular-nums"
                      >
                        <span className="inline-flex items-center gap-1.5 truncate">
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#047857] shrink-0" aria-hidden="true" />
                          {s.lessonId.replace(/^lesson-0?/, 'Bài ')} · {MODE_LABELS_VI[s.mode] ?? s.mode}
                        </span>
                        <span className="font-medium text-[#1C1917] shrink-0">
                          {s.correct}/{s.total}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </aside>

            {/* Right Main Interactive Stage */}
            <div className="lg:col-span-8 xl:col-span-9 min-w-0 space-y-6">
              {isLoadingLesson || !activeLesson ? (
                <div className="bg-white border border-[#E7E5E4] rounded-xl p-12 text-center text-sm text-[#57534E]">
                  Đang tải nội dung bài học...
                </div>
              ) : (
                <>
                  {/* Active Lesson Header + Mode Switcher (unboxed on canvas to avoid card-in-card nesting) */}
                  <div className="space-y-6">
                    <div className="pb-5 border-b border-[#E7E5E4]">
                      <p className="text-xs font-medium text-[#78716C] tabular-nums">
                        Bài học {activeLesson.lessonNumber} · {activeLessonVocab.length} từ vựng ·{' '}
                        {activeTotalQuestions} câu luyện tập
                      </p>
                      <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#1C1917]">
                        {activeLesson.title}
                      </h2>
                      <p className="mt-1 text-sm text-[#57534E]">{activeLesson.subtitle}</p>

                      {/* Interactive Mode Segmented Tabs */}
                      <div
                        role="tablist"
                        aria-label="Chế độ luyện tập"
                        className="mt-5 flex flex-wrap items-center gap-1 p-1 bg-[#EFECE8] rounded-lg"
                      >
                        {practiceTabs.map((tab) => {
                          const Icon = tab.icon;
                          const active = activeMode === tab.id;
                          return (
                            <button
                              key={tab.id}
                              type="button"
                              role="tab"
                              aria-selected={active}
                              onClick={() => {
                                stopChineseSpeech();
                                setActiveMode(tab.id);
                              }}
                              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                active
                                  ? 'bg-white text-[#1C1917] shadow-xs'
                                  : 'text-[#57534E] hover:text-[#1C1917]'
                              }`}
                            >
                              <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                              {tab.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Active Interactive Stage Content */}
                    <div>
                      {activeMode === 'flashcards' && (
                        <FlashcardDeck
                          lessonNumber={activeLesson.lessonNumber}
                          vocab={activeLessonVocab}
                          masteredIds={masteredByLesson[activeLesson.lessonNumber] ?? []}
                          onToggleMastered={handleToggleMastered}
                        />
                      )}

                      {activeMode === 'quiz' && (
                        <VocabQuizModule
                          lessonNumber={activeLesson.lessonNumber}
                          curatedQuestions={activeLesson.quizQuestions}
                          lessonVocab={activeLessonVocab}
                          answerOrderMode={answerOrderMode}
                          onChangeAnswerOrderMode={setAnswerOrderMode}
                          onComplete={(c, t) => handleRecordSummary('quiz', c, t)}
                        />
                      )}

                      {activeMode === 'audio-hanzi' && (
                        <AudioHanziModule
                          lessonNumber={activeLesson.lessonNumber}
                          lessonVocab={activeLessonVocab}
                          answerOrderMode={answerOrderMode}
                          onChangeAnswerOrderMode={setAnswerOrderMode}
                          onComplete={(c, t) => handleRecordSummary('audio-hanzi', c, t)}
                        />
                      )}

                      {activeMode === 'sentence' && (
                        <SentenceCompletionModule
                          lessonNumber={activeLesson.lessonNumber}
                          questions={activeLesson.sentenceQuestions}
                          answerOrderMode={answerOrderMode}
                          onChangeAnswerOrderMode={setAnswerOrderMode}
                          onComplete={(c, t) => handleRecordSummary('sentence', c, t)}
                        />
                      )}

                      {activeMode === 'matching' && (
                        <WordMatchingModule
                          lessonNumber={activeLesson.lessonNumber}
                          matchingSets={activeLesson.matchingSets}
                          lessonVocab={activeLessonVocab}
                          onComplete={(c, t) => handleRecordSummary('matching', c, t)}
                        />
                      )}

                      {activeMode === 'speaking-writing' && (
                        <SpeakingWritingModule
                          lessonNumber={activeLesson.lessonNumber}
                          speakingSentences={activeLesson.speakingSentences ?? []}
                          lessonVocab={activeLessonVocab}
                        />
                      )}

                      {activeMode === 'reading' && activeLesson.readingPassage && (
                        <ReadingComprehensionModule
                          lessonNumber={activeLesson.lessonNumber}
                          passage={activeLesson.readingPassage}
                          answerOrderMode={answerOrderMode}
                          onChangeAnswerOrderMode={setAnswerOrderMode}
                          onComplete={(c, t) => handleRecordSummary('reading', c, t)}
                        />
                      )}

                      {activeMode === 'reading' && !activeLesson.readingPassage && (
                        <div className="bg-white border border-[#E7E5E4] rounded-xl p-10 text-center text-sm text-[#57534E]">
                          Bài học này chưa có đoạn văn đọc hiểu trong tệp JSON.
                        </div>
                      )}

                      {activeMode === 'exam' && (
                        <LessonExamModule
                          lesson={activeLesson}
                          answerOrderMode={answerOrderMode}
                          onChangeAnswerOrderMode={setAnswerOrderMode}
                          onCompleteExam={(c, t) => handleRecordSummary('exam', c, t)}
                        />
                      )}
                    </div>
                  </div>

                  {/* Grammar Highlights for Active Lesson */}
                  {activeLesson.grammarHighlights.length > 0 && (
                    <div id="grammar" className="bg-white border border-[#E7E5E4] rounded-xl p-6 sm:p-7">
                      <div className="flex items-center gap-2 text-sm font-semibold text-[#1C1917]">
                        <BookOpen className="w-4 h-4 text-[#B91C1C]" aria-hidden="true" />
                        Trọng tâm ngữ pháp {activeLesson.title.split(':')[0]}
                      </div>
                      <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-6">
                        {activeLesson.grammarHighlights.map((item, idx) => (
                          <div key={idx} className="space-y-1.5">
                            <p className="font-hanzi text-base font-medium text-[#1C1917]">
                              {item.pattern}
                            </p>
                            <p className="text-sm text-[#57534E] leading-relaxed">
                              {item.explanation}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </section>
        )}

        {/* Section 2: Full Vocabulary Bank */}
        {vocabulary.length > 0 && (
          <VocabularyBank
            vocabulary={vocabulary}
            activeLessonNumber={activeLessonNumber}
          />
        )}

        {/* Section 3: Data Source & Extensibility Hub */}
        {manifest && (
          <DataExtensibilityPanel
            manifest={manifest}
            vocabulary={vocabulary}
            dataBaseUrl={dataBaseUrl}
            onChangeDataBaseUrl={bootstrapData}
            onImportCustomLesson={handleImportCustomLesson}
          />
        )}
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="mt-16 border-t border-[#E7E5E4] bg-white">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#78716C]">
          <span>
            ProjectHanzi · Giáo trình Luyện nói tiếng Trung Quốc cấp tốc — Tập 1 (Trọn bộ Bài 1–15)
          </span>
          {manifest && (
            <div className="flex items-center gap-5">
              <a
                href={manifest.repositories.github}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-[#1C1917] transition-colors"
              >
                GitHub Repository
              </a>
              <a
                href={manifest.repositories.googleDrive}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-[#1C1917] transition-colors"
              >
                Thư mục Google Drive
              </a>
            </div>
          )}
        </div>
      </footer>
    </div>
  );
}
