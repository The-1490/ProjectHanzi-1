import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  HelpCircle,
  RotateCcw,
  Volume2,
  XCircle,
} from 'lucide-react';
import type { SentenceQuestion } from '../../types/hanzi';
import {
  isChineseSpeechSupported,
  normalizeAnswerInput,
  speakChinese,
} from '../../utils/speech';

interface SentenceCompletionModuleProps {
  lessonNumber: number;
  questions: SentenceQuestion[];
  onComplete?: (correct: number, total: number) => void;
}

export function SentenceCompletionModule({
  lessonNumber,
  questions,
  onComplete,
}: SentenceCompletionModuleProps) {
  const [inputMode, setInputMode] = useState<'choice' | 'typing'>('choice');
  const [showPinyin, setShowPinyin] = useState(true);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [typedValue, setTypedValue] = useState('');
  const [showHint, setShowHint] = useState(false);
  const [submittedAnswer, setSubmittedAnswer] = useState<string | null>(null);
  const [results, setResults] = useState<Record<string, boolean>>({});
  const [finished, setFinished] = useState(false);

  const speechAvailable = useMemo(() => isChineseSpeechSupported(), []);

  useEffect(() => {
    setCurrentIdx(0);
    setTypedValue('');
    setShowHint(false);
    setSubmittedAnswer(null);
    setResults({});
    setFinished(false);
  }, [lessonNumber, questions]);

  const currentQ = questions[currentIdx];

  const correctCount = useMemo(
    () => Object.values(results).filter(Boolean).length,
    [results]
  );

  const fullChineseSentence = useMemo(() => {
    if (!currentQ) return '';
    return currentQ.segments.map((s) => s.hanzi).join('');
  }, [currentQ]);

  const checkChoice = (hanzi: string) => {
    if (submittedAnswer !== null || !currentQ) return;
    const isCorrect = hanzi === currentQ.answerHanzi;
    setSubmittedAnswer(hanzi);
    setResults((prev) => ({ ...prev, [currentQ.id]: isCorrect }));
  };

  const checkTyped = (e: React.FormEvent) => {
    e.preventDefault();
    if (submittedAnswer !== null || !currentQ || !typedValue.trim()) return;
    const normalized = normalizeAnswerInput(typedValue);
    const isCorrect = currentQ.acceptedInputs.some(
      (acc) => normalizeAnswerInput(acc) === normalized
    );
    setSubmittedAnswer(typedValue.trim());
    setResults((prev) => ({ ...prev, [currentQ.id]: isCorrect }));
  };

  const handleNext = () => {
    if (currentIdx + 1 >= questions.length) {
      const totalRight = Object.values(results).filter(Boolean).length;
      setFinished(true);
      onComplete?.(totalRight, questions.length);
    } else {
      setCurrentIdx((i) => i + 1);
      setTypedValue('');
      setShowHint(false);
      setSubmittedAnswer(null);
    }
  };

  const handleReset = () => {
    setCurrentIdx(0);
    setTypedValue('');
    setShowHint(false);
    setSubmittedAnswer(null);
    setResults({});
    setFinished(false);
  };

  const isCurrentCorrect = currentQ ? results[currentQ.id] === true : false;

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-[#E7E5E4]">
        <div className="flex items-center gap-1 p-1 bg-[#F5F5F4] rounded-lg">
          <button
            type="button"
            onClick={() => setInputMode('choice')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              inputMode === 'choice'
                ? 'bg-white text-[#1C1917] shadow-xs'
                : 'text-[#57534E] hover:text-[#1C1917]'
            }`}
          >
            Chọn đáp án đúng
          </button>
          <button
            type="button"
            onClick={() => setInputMode('typing')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              inputMode === 'typing'
                ? 'bg-white text-[#1C1917] shadow-xs'
                : 'text-[#57534E] hover:text-[#1C1917]'
            }`}
          >
            Tự điền chỗ trống
          </button>
        </div>

        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => setShowPinyin((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#D6D3D1] bg-white text-[#44403C] hover:border-[#A8A29E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {showPinyin ? (
              <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            {showPinyin ? 'Ẩn chú thích Pinyin' : 'Hiện chú thích Pinyin'}
          </button>

          <span className="text-sm text-[#57534E] tabular-nums whitespace-nowrap">
            Câu <strong className="text-[#1C1917]">{Math.min(currentIdx + 1, questions.length)}</strong> /{' '}
            {questions.length}
          </span>
        </div>
      </div>

      {/* Progress line */}
      <div className="w-full h-1.5 bg-[#E7E5E4] rounded-full overflow-hidden">
        <div
          className="h-full bg-[#B91C1C] transition-all duration-200"
          style={{
            width: `${
              questions.length === 0
                ? 0
                : finished
                  ? 100
                  : ((currentIdx + (submittedAnswer !== null ? 1 : 0)) / questions.length) * 100
            }%`,
          }}
        />
      </div>

      {finished ? (
        <div className="bg-white border border-[#E7E5E4] rounded-xl p-8 max-w-2xl mx-auto">
          <div className="text-center pb-6 border-b border-[#E7E5E4]">
            <p className="text-xs font-medium text-[#78716C]">Hoàn thành bài tập điền câu</p>
            <p className="mt-2 text-4xl font-bold text-[#1C1917] tabular-nums">
              {correctCount} / {questions.length}
            </p>
            <p className="mt-1 text-sm text-[#57534E]">
              Tất cả từ vựng trong câu đều trích từ bảng từ vựng giáo trình.
            </p>
          </div>

          <div className="mt-6 space-y-4">
            {questions.map((q) => {
              const ok = results[q.id];
              return (
                <div
                  key={q.id}
                  className="py-3 border-b border-[#F5F5F4] last:border-b-0 flex items-start justify-between gap-4"
                >
                  <div className="flex items-start gap-2.5">
                    {ok ? (
                      <CheckCircle2 className="w-4 h-4 text-[#047857] shrink-0 mt-1" aria-hidden="true" />
                    ) : (
                      <XCircle className="w-4 h-4 text-[#B91C1C] shrink-0 mt-1" aria-hidden="true" />
                    )}
                    <div>
                      <p className="font-hanzi text-lg text-[#1C1917]">
                        {q.segments.map((s) => s.hanzi).join('')}
                      </p>
                      <p className="text-xs text-[#57534E] mt-0.5">{q.translationVi}</p>
                    </div>
                  </div>
                  <span className={`text-xs font-medium shrink-0 ${ok ? 'text-[#047857]' : 'text-[#B91C1C]'}`}>
                    {ok ? 'Đúng' : `Đáp án: ${q.answerHanzi}`}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="mt-8 flex justify-center">
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#B91C1C] hover:bg-[#991B1B] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              Làm lại phần hoàn chỉnh câu
            </button>
          </div>
        </div>
      ) : currentQ ? (
        <div className="bg-white border border-[#E7E5E4] rounded-xl p-6 sm:p-8 max-w-3xl mx-auto">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-[#78716C]">Ngữ cảnh câu</p>
              <p className="mt-1 text-base font-medium text-[#1C1917]">{currentQ.contextVi}</p>
            </div>
            {speechAvailable && submittedAnswer !== null && (
              <button
                type="button"
                onClick={() => speakChinese(fullChineseSentence)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#44403C] bg-[#F5F5F4] hover:bg-[#E7E5E4] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Volume2 className="w-4 h-4" aria-hidden="true" />
                Nghe cả câu
              </button>
            )}
          </div>

          {/* Ruby Pinyin Sentence Display */}
          <div className="mt-7 py-7 px-5 bg-[#FAFAF9] border border-[#E7E5E4] rounded-xl flex flex-wrap items-end justify-center gap-x-2 gap-y-5 leading-none">
            {currentQ.segments.map((seg, i) => {
              if (seg.isBlank) {
                const revealed = submittedAnswer !== null;
                return (
                  <span
                    key={`${currentQ.id}-seg-${i}`}
                    className="inline-flex flex-col items-center mx-1"
                  >
                    {showPinyin && (
                      <span className="text-xs font-medium h-4 mb-1 text-[#B91C1C]">
                        {revealed ? seg.pinyin : showHint ? seg.pinyin : '···'}
                      </span>
                    )}
                    <span
                      className={`inline-flex items-center justify-center min-w-[76px] px-3 py-1.5 rounded-lg border-2 font-hanzi text-3xl sm:text-4xl font-medium transition-colors ${
                        revealed
                          ? isCurrentCorrect
                            ? 'border-[#047857] bg-[#ECFDF5] text-[#065F46]'
                            : 'border-[#B91C1C] bg-[#FEF2F2] text-[#991B1B]'
                          : 'border-dashed border-[#B91C1C] bg-white text-[#A8A29E]'
                      }`}
                    >
                      {revealed ? seg.hanzi : '？'}
                    </span>
                  </span>
                );
              }

              const isPunct = !seg.pinyin;
              return (
                <span
                  key={`${currentQ.id}-seg-${i}`}
                  className="inline-flex flex-col items-center"
                >
                  {showPinyin && (
                    <span className="text-xs text-[#78716C] h-4 mb-1">
                      {isPunct ? '' : seg.pinyin}
                    </span>
                  )}
                  <span className="font-hanzi text-3xl sm:text-4xl text-[#1C1917] py-1.5">
                    {seg.hanzi}
                  </span>
                </span>
              );
            })}
          </div>

          {/* Interactive Answer Area */}
          {inputMode === 'choice' ? (
            <div className="mt-7 grid grid-cols-2 sm:grid-cols-4 gap-3">
              {currentQ.options.map((opt) => {
                const revealed = submittedAnswer !== null;
                const isSelected = submittedAnswer === opt.hanzi;
                const isRight = opt.hanzi === currentQ.answerHanzi;

                let cls =
                  'border-[#D6D3D1] bg-white text-[#1C1917] hover:border-[#1C1917] hover:bg-[#FAFAF9]';
                if (revealed) {
                  if (isRight) {
                    cls = 'border-[#047857] bg-[#ECFDF5] text-[#065F46]';
                  } else if (isSelected) {
                    cls = 'border-[#B91C1C] bg-[#FEF2F2] text-[#991B1B]';
                  } else {
                    cls = 'border-[#E7E5E4] bg-[#FAFAF9] text-[#A8A29E]';
                  }
                }

                return (
                  <button
                    key={opt.hanzi}
                    type="button"
                    disabled={revealed}
                    onClick={() => checkChoice(opt.hanzi)}
                    className={`min-h-[72px] px-3 py-3 rounded-lg border transition-colors flex flex-col items-center justify-center gap-1 ${
                      revealed ? 'cursor-default' : 'cursor-pointer'
                    } ${cls}`}
                  >
                    <span className="font-hanzi text-2xl font-medium">{opt.hanzi}</span>
                    {showPinyin && (
                      <span className="text-xs text-[#57534E]">{opt.pinyin}</span>
                    )}
                  </button>
                );
              })}
            </div>
          ) : (
            <form onSubmit={checkTyped} className="mt-7 space-y-3">
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  type="text"
                  value={typedValue}
                  disabled={submittedAnswer !== null}
                  onChange={(e) => setTypedValue(e.target.value)}
                  placeholder="Nhập chữ Hán hoặc Pinyin (có dấu hoặc không dấu)..."
                  aria-label="Nhập từ điền vào chỗ trống"
                  className="flex-1 min-h-[46px] px-4 py-2.5 text-base bg-white border border-[#D6D3D1] rounded-lg text-[#1C1917] placeholder:text-[#A8A29E] focus:outline-none focus:border-[#B91C1C] focus:ring-2 focus:ring-[#B91C1C]/15 disabled:bg-[#F5F5F4]"
                />
                <button
                  type="submit"
                  disabled={submittedAnswer !== null || !typedValue.trim()}
                  className="px-5 py-2.5 text-sm font-medium text-white bg-[#B91C1C] hover:bg-[#991B1B] disabled:bg-[#D6D3D1] disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  Kiểm tra
                </button>
              </div>
              {submittedAnswer === null && (
                <div className="flex items-center justify-between text-xs text-[#78716C]">
                  <span>Chấp nhận Hán tự ({currentQ.answerHanzi.length} chữ) hoặc Pinyin không dấu.</span>
                  <button
                    type="button"
                    onClick={() => setShowHint(true)}
                    className="inline-flex items-center gap-1 text-[#57534E] hover:text-[#1C1917] font-medium cursor-pointer"
                  >
                    <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
                    {showHint ? `Gợi ý Pinyin: ${currentQ.answerPinyin}` : 'Xem gợi ý Pinyin'}
                  </button>
                </div>
              )}
            </form>
          )}

          {/* Feedback area */}
          {submittedAnswer !== null && (
            <div className="mt-6 pt-5 border-t border-[#E7E5E4] flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-2.5 max-w-xl">
                {isCurrentCorrect ? (
                  <CheckCircle2 className="w-5 h-5 text-[#047857] shrink-0 mt-0.5" aria-hidden="true" />
                ) : (
                  <XCircle className="w-5 h-5 text-[#B91C1C] shrink-0 mt-0.5" aria-hidden="true" />
                )}
                <div className="text-sm space-y-1">
                  <p className={`font-semibold ${isCurrentCorrect ? 'text-[#047857]' : 'text-[#B91C1C]'}`}>
                    {isCurrentCorrect
                      ? 'Chính xác'
                      : `Chưa đúng — Đáp án đúng là ${currentQ.answerHanzi} (${currentQ.answerPinyin})`}
                  </p>
                  <p className="text-[#1C1917] font-medium">Dịch nghĩa: {currentQ.translationVi}</p>
                  <p className="text-[#57534E]">{currentQ.noteVi}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleNext}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-medium text-white bg-[#1C1917] hover:bg-[#292524] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {currentIdx + 1 >= questions.length ? 'Xem tổng kết' : 'Câu tiếp theo'}
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
