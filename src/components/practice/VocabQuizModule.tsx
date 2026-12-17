import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, RotateCcw, Shuffle, Volume2, XCircle } from 'lucide-react';
import type { AnswerOrderMode, QuizDirection, QuizQuestion, VocabEntry } from '../../types/hanzi';
import { orderOptions } from '../../utils/optionsOrder';
import { isChineseSpeechSupported, speakChinese } from '../../utils/speech';

interface VocabQuizModuleProps {
  lessonNumber: number;
  curatedQuestions: QuizQuestion[];
  lessonVocab: VocabEntry[];
  answerOrderMode: AnswerOrderMode;
  onChangeAnswerOrderMode: (mode: AnswerOrderMode) => void;
  onComplete?: (correct: number, total: number) => void;
}

function applyOptionOrder(list: QuizQuestion[], mode: AnswerOrderMode): QuizQuestion[] {
  return list.map((q) => ({
    ...q,
    options: orderOptions(q.options, (opt) => opt === q.answer, mode),
  }));
}

function buildRandomQuiz(
  lessonVocab: VocabEntry[],
  mode: AnswerOrderMode,
  count = 10
): QuizQuestion[] {
  const pool = [...lessonVocab];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const selected = pool.slice(0, Math.min(count, pool.length));
  const directions: QuizDirection[] = [
    'hanzi-to-pinyin',
    'hanzi-to-meaning',
    'meaning-to-hanzi',
    'pinyin-to-hanzi',
  ];

  return selected.map((word, idx) => {
    const direction = directions[idx % directions.length];
    const distractors = lessonVocab
      .filter((w) => w.id !== word.id)
      .sort(() => Math.random() - 0.5)
      .slice(0, 3);
    const cleanW = word.hanzi.replace(/（.*?）/g, '').trim();

    let prompt = cleanW;
    let promptSub = 'Chọn phiên âm Pinyin đúng cho chữ Hán';
    let answer = word.pinyin;
    let rawOptions: string[] = [];

    if (direction === 'hanzi-to-pinyin') {
      prompt = cleanW;
      promptSub = 'Chọn phiên âm Pinyin đúng cho chữ Hán';
      answer = word.pinyin;
      rawOptions = [word.pinyin, ...distractors.map((d) => d.pinyin)];
    } else if (direction === 'hanzi-to-meaning') {
      prompt = cleanW;
      promptSub = 'Chọn nghĩa tiếng Việt đúng';
      answer = word.meaningVi;
      rawOptions = [word.meaningVi, ...distractors.map((d) => d.meaningVi)];
    } else if (direction === 'meaning-to-hanzi') {
      prompt = word.meaningVi;
      promptSub = 'Chọn chữ Hán tương ứng';
      answer = cleanW;
      rawOptions = [cleanW, ...distractors.map((d) => d.hanzi.replace(/（.*?）/g, '').trim())];
    } else {
      prompt = word.pinyin;
      promptSub = 'Chọn chữ Hán khớp với phiên âm Pinyin';
      answer = cleanW;
      rawOptions = [cleanW, ...distractors.map((d) => d.hanzi.replace(/（.*?）/g, '').trim())];
    }

    const uniqueOptions = Array.from(new Set(rawOptions));
    const ordered = orderOptions(uniqueOptions, (opt) => opt === answer, mode);

    return {
      id: `rand-${word.id}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      direction,
      prompt,
      promptSub,
      options: ordered,
      answer,
      meaningVi: word.meaningVi,
      hanzi: cleanW,
      pinyin: word.pinyin,
    };
  });
}

export function VocabQuizModule({
  lessonNumber,
  curatedQuestions,
  lessonVocab,
  answerOrderMode,
  onChangeAnswerOrderMode,
  onComplete,
}: VocabQuizModuleProps) {
  const [sourceMode, setSourceMode] = useState<'curated' | 'random'>('curated');
  const [questions, setQuestions] = useState<QuizQuestion[]>(() =>
    applyOptionOrder(curatedQuestions, answerOrderMode)
  );
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [finished, setFinished] = useState(false);

  const speechAvailable = useMemo(() => isChineseSpeechSupported(), []);

  const startCurated = useCallback(
    (orderMode = answerOrderMode) => {
      setSourceMode('curated');
      setQuestions(applyOptionOrder(curatedQuestions, orderMode));
      setCurrentIdx(0);
      setSelectedOption(null);
      setAnswers({});
      setFinished(false);
    },
    [curatedQuestions, answerOrderMode]
  );

  const startRandom = useCallback(
    (orderMode = answerOrderMode) => {
      setSourceMode('random');
      setQuestions(
        buildRandomQuiz(lessonVocab, orderMode, Math.min(10, lessonVocab.length))
      );
      setCurrentIdx(0);
      setSelectedOption(null);
      setAnswers({});
      setFinished(false);
    },
    [lessonVocab, answerOrderMode]
  );

  useEffect(() => {
    setSourceMode('curated');
    setQuestions(applyOptionOrder(curatedQuestions, answerOrderMode));
    setCurrentIdx(0);
    setSelectedOption(null);
    setAnswers({});
    setFinished(false);
  }, [lessonNumber, curatedQuestions, answerOrderMode]);

  const currentQ = questions[currentIdx];

  const correctCount = useMemo(() => {
    return questions.reduce((acc, q) => (answers[q.id] === q.answer ? acc + 1 : acc), 0);
  }, [questions, answers]);

  const handleSelect = (option: string) => {
    if (selectedOption !== null || !currentQ) return;
    setSelectedOption(option);
    setAnswers((prev) => ({ ...prev, [currentQ.id]: option }));
  };

  const handleNext = () => {
    if (currentIdx + 1 >= questions.length) {
      const finalCorrect = questions.reduce(
        (acc, q) => (answers[q.id] === q.answer ? acc + 1 : acc),
        0
      );
      setFinished(true);
      onComplete?.(finalCorrect, questions.length);
    } else {
      setCurrentIdx((i) => i + 1);
      setSelectedOption(null);
    }
  };

  const retryMissed = () => {
    const missed = questions.filter((q) => answers[q.id] !== q.answer);
    if (missed.length === 0) return;
    setQuestions(applyOptionOrder(missed, answerOrderMode));
    setCurrentIdx(0);
    setSelectedOption(null);
    setAnswers({});
    setFinished(false);
  };

  const isPromptHanzi =
    currentQ?.direction === 'hanzi-to-pinyin' || currentQ?.direction === 'hanzi-to-meaning';
  const areOptionsHanzi =
    currentQ?.direction === 'meaning-to-hanzi' || currentQ?.direction === 'pinyin-to-hanzi';

  return (
    <div className="space-y-6">
      {/* Mode bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-[#E7E5E4]">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-[#F5F5F4] rounded-lg">
            <button
              type="button"
              onClick={() => startCurated()}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                sourceMode === 'curated'
                  ? 'bg-white text-[#1C1917] shadow-xs'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              Bộ câu chuẩn ({curatedQuestions.length} câu)
            </button>
            <button
              type="button"
              onClick={() => startRandom()}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                sourceMode === 'random'
                  ? 'bg-white text-[#1C1917] shadow-xs'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              <Shuffle className="w-3.5 h-3.5" aria-hidden="true" />
              Đề ngẫu nhiên
            </button>
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#F5F5F4] rounded-lg">
            <button
              type="button"
              onClick={() => onChangeAnswerOrderMode('shuffle')}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                answerOrderMode === 'shuffle'
                  ? 'bg-white text-[#1C1917] shadow-xs'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              Đáp án A–D ngẫu nhiên
            </button>
            <button
              type="button"
              onClick={() => onChangeAnswerOrderMode('default-a')}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                answerOrderMode === 'default-a'
                  ? 'bg-white text-[#1C1917] shadow-xs'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              Mặc định câu A
            </button>
          </div>
        </div>

        <div className="text-sm text-[#57534E] tabular-nums">
          {finished ? (
            <span>
              Hoàn thành · Đúng <strong className="text-[#1C1917]">{correctCount}/{questions.length}</strong>
            </span>
          ) : (
            <span>
              Câu <strong className="text-[#1C1917]">{currentIdx + 1}</strong> / {questions.length} · Đúng{' '}
              <strong className="text-[#047857]">{correctCount}</strong>
            </span>
          )}
        </div>
      </div>

      {/* Progress hairline */}
      <div className="w-full h-1.5 bg-[#E7E5E4] rounded-full overflow-hidden">
        <div
          className="h-full bg-[#B91C1C] transition-all duration-200"
          style={{
            width: `${
              questions.length === 0
                ? 0
                : finished
                  ? 100
                  : ((currentIdx + (selectedOption ? 1 : 0)) / questions.length) * 100
            }%`,
          }}
        />
      </div>

      {finished ? (
        <div className="bg-white border border-[#E7E5E4] rounded-xl p-8 max-w-2xl mx-auto">
          <div className="text-center pb-6 border-b border-[#E7E5E4]">
            <p className="text-xs font-medium text-[#78716C]">Kết quả trắc nghiệm từ vựng</p>
            <p className="mt-2 text-4xl font-bold text-[#1C1917] tabular-nums">
              {correctCount} / {questions.length}
            </p>
            <p className="mt-1 text-sm text-[#57534E] tabular-nums">
              Độ chính xác: {Math.round((correctCount / Math.max(1, questions.length)) * 100)}%
            </p>
          </div>

          <div className="mt-6 space-y-3">
            {questions.map((q) => {
              const isRight = answers[q.id] === q.answer;
              return (
                <div
                  key={q.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 border-b border-[#F5F5F4] last:border-b-0"
                >
                  <div className="flex items-center gap-3">
                    {isRight ? (
                      <CheckCircle2 className="w-4 h-4 text-[#047857] shrink-0" aria-hidden="true" />
                    ) : (
                      <XCircle className="w-4 h-4 text-[#B91C1C] shrink-0" aria-hidden="true" />
                    )}
                    <div>
                      <span className="font-hanzi text-lg font-medium text-[#1C1917] mr-2">
                        {q.hanzi}
                      </span>
                      <span className="text-sm text-[#B91C1C] font-medium mr-2">{q.pinyin}</span>
                      <span className="text-sm text-[#57534E]">— {q.meaningVi}</span>
                    </div>
                  </div>
                  <span
                    className={`text-xs font-medium ${
                      isRight ? 'text-[#047857]' : 'text-[#B91C1C]'
                    }`}
                  >
                    {isRight ? 'Đúng' : `Bạn chọn: ${answers[q.id] ?? '—'}`}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            {correctCount < questions.length && (
              <button
                type="button"
                onClick={retryMissed}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#B91C1C] hover:bg-[#991B1B] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                Ôn lại {questions.length - correctCount} câu sai
              </button>
            )}
            <button
              type="button"
              onClick={() => startRandom()}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#1C1917] bg-white border border-[#D6D3D1] hover:bg-[#F5F5F4] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Shuffle className="w-4 h-4" aria-hidden="true" />
              Tạo đề ngẫu nhiên mới
            </button>
            <button
              type="button"
              onClick={() => startCurated()}
              className="px-4 py-2.5 text-sm font-medium text-[#57534E] hover:text-[#1C1917] transition-colors cursor-pointer whitespace-nowrap"
            >
              Làm lại bộ chuẩn
            </button>
          </div>
        </div>
      ) : currentQ ? (
        <div className="bg-white border border-[#E7E5E4] rounded-xl p-6 sm:p-8 max-w-2xl mx-auto">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-[#78716C]">{currentQ.promptSub}</p>
              <div
                className={`mt-3 text-[#1C1917] ${
                  isPromptHanzi
                    ? 'font-hanzi text-5xl sm:text-6xl font-medium tracking-wide'
                    : 'text-3xl sm:text-4xl font-semibold'
                }`}
              >
                {currentQ.prompt}
              </div>
            </div>
            {speechAvailable && (isPromptHanzi || selectedOption !== null) && (
              <button
                type="button"
                onClick={() => speakChinese(currentQ.hanzi)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#44403C] bg-[#F5F5F4] hover:bg-[#E7E5E4] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Volume2 className="w-4 h-4" aria-hidden="true" />
                Nghe từ
              </button>
            )}
          </div>

          <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-3">
            {currentQ.options.map((opt, idx) => {
              const isSelected = selectedOption === opt;
              const isCorrectAnswer = opt === currentQ.answer;
              const revealed = selectedOption !== null;

              let buttonClasses =
                'border-[#D6D3D1] bg-white text-[#1C1917] hover:border-[#1C1917] hover:bg-[#FAFAF9]';
              if (revealed) {
                if (isCorrectAnswer) {
                  buttonClasses = 'border-[#047857] bg-[#ECFDF5] text-[#065F46]';
                } else if (isSelected) {
                  buttonClasses = 'border-[#B91C1C] bg-[#FEF2F2] text-[#991B1B]';
                } else {
                  buttonClasses = 'border-[#E7E5E4] bg-[#FAFAF9] text-[#78716C]';
                }
              }

              return (
                <button
                  key={`${currentQ.id}-${opt}`}
                  type="button"
                  disabled={revealed}
                  onClick={() => handleSelect(opt)}
                  className={`min-h-[60px] px-4 py-3 text-left rounded-lg border transition-colors flex items-center justify-between gap-3 ${
                    revealed ? 'cursor-default' : 'cursor-pointer'
                  } ${buttonClasses}`}
                >
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-mono text-[#78716C] tabular-nums">
                      {String.fromCharCode(65 + idx)}.
                    </span>
                    <span
                      className={
                        areOptionsHanzi
                          ? 'font-hanzi text-2xl font-medium'
                          : 'text-base font-medium'
                      }
                    >
                      {opt}
                    </span>
                  </div>
                  {revealed && isCorrectAnswer && (
                    <CheckCircle2 className="w-4 h-4 text-[#047857] shrink-0" aria-hidden="true" />
                  )}
                  {revealed && isSelected && !isCorrectAnswer && (
                    <XCircle className="w-4 h-4 text-[#B91C1C] shrink-0" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>

          {selectedOption !== null && (
            <div className="mt-6 pt-5 border-t border-[#E7E5E4] flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-start gap-2.5">
                {selectedOption === currentQ.answer ? (
                  <CheckCircle2 className="w-5 h-5 text-[#047857] shrink-0 mt-0.5" aria-hidden="true" />
                ) : (
                  <XCircle className="w-5 h-5 text-[#B91C1C] shrink-0 mt-0.5" aria-hidden="true" />
                )}
                <div className="text-sm">
                  <p
                    className={`font-semibold ${
                      selectedOption === currentQ.answer ? 'text-[#047857]' : 'text-[#B91C1C]'
                    }`}
                  >
                    {selectedOption === currentQ.answer
                      ? 'Chính xác'
                      : `Chưa đúng — Đáp án đúng là "${currentQ.answer}"`}
                  </p>
                  <p className="mt-0.5 text-[#57534E]">
                    <span className="font-hanzi text-base text-[#1C1917] mr-1.5">
                      {currentQ.hanzi}
                    </span>
                    <span className="text-[#B91C1C] font-medium mr-1.5">{currentQ.pinyin}</span>
                    <span>· {currentQ.meaningVi}</span>
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleNext}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-medium text-white bg-[#1C1917] hover:bg-[#292524] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {currentIdx + 1 >= questions.length ? 'Xem kết quả' : 'Câu tiếp theo'}
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
