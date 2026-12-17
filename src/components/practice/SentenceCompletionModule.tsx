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
import type {
  AnswerOrderMode,
  SentenceBlank,
  SentenceOption,
  SentenceQuestion,
} from '../../types/hanzi';
import { orderOptions } from '../../utils/optionsOrder';
import {
  isChineseSpeechSupported,
  normalizeAnswerInput,
  speakChinese,
} from '../../utils/speech';

interface SentenceCompletionModuleProps {
  lessonNumber: number;
  questions: SentenceQuestion[];
  answerOrderMode: AnswerOrderMode;
  onChangeAnswerOrderMode: (mode: AnswerOrderMode) => void;
  onComplete?: (correct: number, total: number) => void;
}

function getBlanks(q: SentenceQuestion): SentenceBlank[] {
  if (q.blanks && q.blanks.length > 0) return q.blanks;
  return [
    {
      index: 0,
      answerHanzi: q.answerHanzi,
      answerPinyin: q.answerPinyin,
      acceptedInputs: q.acceptedInputs,
      options: q.options,
    },
  ];
}

export function SentenceCompletionModule({
  lessonNumber,
  questions,
  answerOrderMode,
  onChangeAnswerOrderMode,
  onComplete,
}: SentenceCompletionModuleProps) {
  const [inputMode, setInputMode] = useState<'choice' | 'typing'>('choice');
  const [showPinyin, setShowPinyin] = useState(true);
  const [currentIdx, setCurrentIdx] = useState(0);

  // Per-blank selections & typed inputs for the active sentence
  const [activeBlankIdx, setActiveBlankIdx] = useState(0);
  const [selectedByBlank, setSelectedByBlank] = useState<Record<number, string>>({});
  const [typedByBlank, setTypedByBlank] = useState<Record<number, string>>({});
  const [showHint, setShowHint] = useState(false);

  // Whether current question has been checked
  const [checked, setChecked] = useState(false);
  const [blankGrades, setBlankGrades] = useState<Record<number, boolean>>({});
  const [results, setResults] = useState<Record<string, boolean>>({});
  const [finished, setFinished] = useState(false);
  const [orderedBlankOptions, setOrderedBlankOptions] = useState<Record<number, SentenceOption[]>>({});

  const speechAvailable = useMemo(() => isChineseSpeechSupported(), []);

  const currentQ = questions[currentIdx];
  const currentBlanks = useMemo(() => (currentQ ? getBlanks(currentQ) : []), [currentQ]);

  useEffect(() => {
    setCurrentIdx(0);
    setActiveBlankIdx(0);
    setSelectedByBlank({});
    setTypedByBlank({});
    setShowHint(false);
    setChecked(false);
    setBlankGrades({});
    setResults({});
    setFinished(false);
  }, [lessonNumber, questions]);

  // Re-order options whenever question or answerOrderMode changes
  useEffect(() => {
    if (!currentQ) return;
    const blanks = getBlanks(currentQ);
    const nextMap: Record<number, SentenceOption[]> = {};
    for (const b of blanks) {
      nextMap[b.index] = orderOptions(
        b.options,
        (opt) => opt.hanzi === b.answerHanzi,
        answerOrderMode
      );
    }
    setOrderedBlankOptions(nextMap);
  }, [currentQ, answerOrderMode, currentIdx]);

  const correctCount = useMemo(
    () => Object.values(results).filter(Boolean).length,
    [results]
  );

  const fullChineseSentence = useMemo(() => {
    if (!currentQ) return '';
    return currentQ.segments.map((s) => s.hanzi).join('');
  }, [currentQ]);

  const gradeChoiceAnswers = (selections: Record<number, string>) => {
    if (!currentQ) return;
    const grades: Record<number, boolean> = {};
    let allCorrect = true;
    for (const b of currentBlanks) {
      const ok = selections[b.index] === b.answerHanzi;
      grades[b.index] = ok;
      if (!ok) allCorrect = false;
    }
    setBlankGrades(grades);
    setChecked(true);
    setResults((prev) => ({ ...prev, [currentQ.id]: allCorrect }));
  };

  const handlePickOption = (hanzi: string) => {
    if (checked || !currentQ) return;
    const nextSelections = { ...selectedByBlank, [activeBlankIdx]: hanzi };
    setSelectedByBlank(nextSelections);

    if (currentBlanks.length === 1) {
      gradeChoiceAnswers(nextSelections);
      return;
    }

    // Move focus to the next unfilled blank if any
    const nextUnfilled = currentBlanks.find(
      (b) => nextSelections[b.index] === undefined
    );
    if (nextUnfilled) {
      setActiveBlankIdx(nextUnfilled.index);
    }
  };

  const handleSubmitChoices = () => {
    if (checked || !currentQ) return;
    gradeChoiceAnswers(selectedByBlank);
  };

  const handleSubmitTyped = (e: React.FormEvent) => {
    e.preventDefault();
    if (checked || !currentQ) return;
    const grades: Record<number, boolean> = {};
    let allCorrect = true;
    for (const b of currentBlanks) {
      const raw = (typedByBlank[b.index] ?? '').trim();
      const normalized = normalizeAnswerInput(raw);
      const ok =
        raw.length > 0 &&
        b.acceptedInputs.some((acc) => normalizeAnswerInput(acc) === normalized);
      grades[b.index] = ok;
      if (!ok) allCorrect = false;
    }
    setBlankGrades(grades);
    setChecked(true);
    setResults((prev) => ({ ...prev, [currentQ.id]: allCorrect }));
  };

  const handleNext = () => {
    if (currentIdx + 1 >= questions.length) {
      const totalRight = Object.values(results).filter(Boolean).length;
      setFinished(true);
      onComplete?.(totalRight, questions.length);
    } else {
      setCurrentIdx((i) => i + 1);
      setActiveBlankIdx(0);
      setSelectedByBlank({});
      setTypedByBlank({});
      setShowHint(false);
      setChecked(false);
      setBlankGrades({});
    }
  };

  const handleReset = () => {
    setCurrentIdx(0);
    setActiveBlankIdx(0);
    setSelectedByBlank({});
    setTypedByBlank({});
    setShowHint(false);
    setChecked(false);
    setBlankGrades({});
    setResults({});
    setFinished(false);
  };

  const isCurrentAllCorrect = currentQ ? results[currentQ.id] === true : false;
  const allChoicesFilled = currentBlanks.every((b) => selectedByBlank[b.index] !== undefined);
  const allTypedFilled = currentBlanks.every(
    (b) => (typedByBlank[b.index] ?? '').trim().length > 0
  );

  // Track visual blank counter for legacy segments without explicit blankIndex
  let runningBlankCounter = 0;

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-[#E7E5E4]">
        <div className="flex flex-wrap items-center gap-2">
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
            {showPinyin ? 'Ẩn Pinyin' : 'Hiện Pinyin'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {inputMode === 'choice' && (
            <div className="flex items-center gap-1 p-1 bg-[#F5F5F4] rounded-lg">
              <button
                type="button"
                onClick={() => onChangeAnswerOrderMode('shuffle')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  answerOrderMode === 'default-a'
                    ? 'bg-white text-[#1C1917] shadow-xs'
                    : 'text-[#57534E] hover:text-[#1C1917]'
                }`}
              >
                Mặc định câu A
              </button>
            </div>
          )}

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
                  : ((currentIdx + (checked ? 1 : 0)) / questions.length) * 100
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
              Bao gồm cả câu khuyết 1, 2 và 3 chỗ trống trích từ bảng từ vựng giáo trình.
            </p>
          </div>

          <div className="mt-6 space-y-4">
            {questions.map((q) => {
              const ok = results[q.id];
              const bList = getBlanks(q);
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
                    {ok
                      ? 'Đúng'
                      : `Đáp án: ${bList.map((b) => b.answerHanzi).join(' · ')}`}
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
              <p className="text-xs font-medium text-[#78716C] tabular-nums">
                Ngữ cảnh câu · Khuyết {currentBlanks.length} chỗ trống
              </p>
              <p className="mt-1 text-base font-medium text-[#1C1917]">{currentQ.contextVi}</p>
            </div>
            {speechAvailable && checked && (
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

          {/* Ruby Pinyin Multi-Blank Sentence Display */}
          <div className="mt-7 py-7 px-5 bg-[#FAFAF9] border border-[#E7E5E4] rounded-xl flex flex-wrap items-end justify-center gap-x-2 gap-y-5 leading-none">
            {currentQ.segments.map((seg, i) => {
              if (seg.isBlank) {
                const bIdx = seg.blankIndex ?? runningBlankCounter++;
                const chosenHanzi =
                  inputMode === 'choice' ? selectedByBlank[bIdx] : typedByBlank[bIdx];
                const isActive = !checked && activeBlankIdx === bIdx;
                const isThisRight = blankGrades[bIdx] === true;
                const blankObj = currentBlanks[bIdx];
                const chosenOptionPinyin =
                  blankObj?.options.find((o) => o.hanzi === chosenHanzi)?.pinyin ?? '';

                return (
                  <button
                    key={`${currentQ.id}-seg-${i}`}
                    type="button"
                    disabled={checked}
                    onClick={() => setActiveBlankIdx(bIdx)}
                    className={`inline-flex flex-col items-center mx-1 focus:outline-none ${
                      checked ? 'cursor-default' : 'cursor-pointer'
                    }`}
                  >
                    {showPinyin && (
                      <span className="text-xs font-medium h-4 mb-1 text-[#B91C1C]">
                        {checked
                          ? seg.pinyin
                          : chosenOptionPinyin
                            ? chosenOptionPinyin
                            : showHint
                              ? seg.pinyin
                              : `Ô ${bIdx + 1}`}
                      </span>
                    )}
                    <span
                      className={`inline-flex items-center justify-center min-w-[74px] px-3 py-1.5 rounded-lg border-2 font-hanzi text-2xl sm:text-3xl font-medium transition-colors ${
                        checked
                          ? isThisRight
                            ? 'border-[#047857] bg-[#ECFDF5] text-[#065F46]'
                            : 'border-[#B91C1C] bg-[#FEF2F2] text-[#991B1B]'
                          : isActive
                            ? 'border-[#B91C1C] bg-white text-[#1C1917] ring-2 ring-[#B91C1C]/20'
                            : chosenHanzi
                              ? 'border-[#1C1917] bg-white text-[#1C1917]'
                              : 'border-dashed border-[#B91C1C]/60 bg-white text-[#A8A29E]'
                      }`}
                    >
                      {checked
                        ? seg.hanzi
                        : chosenHanzi
                          ? chosenHanzi
                          : `(${bIdx + 1})`}
                    </span>
                  </button>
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
                  <span className="font-hanzi text-2xl sm:text-3xl text-[#1C1917] py-1.5">
                    {seg.hanzi}
                  </span>
                </span>
              );
            })}
          </div>

          {/* Interactive Answer Area */}
          {inputMode === 'choice' ? (
            <div className="mt-7 space-y-5">
              {/* Blank Selector Tabs when multi-blank */}
              {currentBlanks.length > 1 && !checked && (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-1 p-1 bg-[#F5F5F4] rounded-lg">
                    {currentBlanks.map((b) => {
                      const filled = selectedByBlank[b.index];
                      return (
                        <button
                          key={b.index}
                          type="button"
                          onClick={() => setActiveBlankIdx(b.index)}
                          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            activeBlankIdx === b.index
                              ? 'bg-white text-[#1C1917] shadow-xs'
                              : 'text-[#57534E] hover:text-[#1C1917]'
                          }`}
                        >
                          Chỗ trống {b.index + 1}
                          {filled ? `: ${filled}` : ''}
                        </button>
                      );
                    })}
                  </div>
                  <span className="text-xs text-[#78716C]">
                    Đang chọn đáp án cho Chỗ trống {activeBlankIdx + 1}
                  </span>
                </div>
              )}

              {/* 4 Options for Active Blank */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {(orderedBlankOptions[activeBlankIdx] ?? currentBlanks[activeBlankIdx]?.options ?? []).map(
                  (opt, idx) => {
                    const activeBlankObj = currentBlanks[activeBlankIdx];
                    const isSelected = selectedByBlank[activeBlankIdx] === opt.hanzi;
                    const isRight = opt.hanzi === activeBlankObj?.answerHanzi;

                    let cls =
                      'border-[#D6D3D1] bg-white text-[#1C1917] hover:border-[#1C1917] hover:bg-[#FAFAF9]';
                    if (checked) {
                      if (isRight) cls = 'border-[#047857] bg-[#ECFDF5] text-[#065F46]';
                      else if (isSelected) cls = 'border-[#B91C1C] bg-[#FEF2F2] text-[#991B1B]';
                      else cls = 'border-[#E7E5E4] bg-[#FAFAF9] text-[#A8A29E]';
                    } else if (isSelected) {
                      cls = 'border-[#B91C1C] bg-[#FEF2F2]/60 text-[#1C1917] ring-1 ring-[#B91C1C]';
                    }

                    return (
                      <button
                        key={`${activeBlankIdx}-${opt.hanzi}`}
                        type="button"
                        disabled={checked}
                        onClick={() => handlePickOption(opt.hanzi)}
                        className={`min-h-[72px] px-3 py-3 rounded-lg border transition-colors flex flex-col items-center justify-center gap-1 relative ${
                          checked ? 'cursor-default' : 'cursor-pointer'
                        } ${cls}`}
                      >
                        <span className="absolute top-1.5 left-2.5 text-[11px] font-mono text-[#78716C]">
                          {String.fromCharCode(65 + idx)}
                        </span>
                        <span className="font-hanzi text-2xl font-medium">{opt.hanzi}</span>
                        {showPinyin && (
                          <span className="text-xs text-[#57534E]">{opt.pinyin}</span>
                        )}
                      </button>
                    );
                  }
                )}
              </div>

              {currentBlanks.length > 1 && !checked && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={!allChoicesFilled}
                    onClick={handleSubmitChoices}
                    className="px-5 py-2.5 text-sm font-medium text-white bg-[#B91C1C] hover:bg-[#991B1B] disabled:bg-[#D6D3D1] disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Kiểm tra cả {currentBlanks.length} chỗ trống
                  </button>
                </div>
              )}
            </div>
          ) : (
            <form onSubmit={handleSubmitTyped} className="mt-7 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {currentBlanks.map((b) => (
                  <div key={b.index} className="space-y-1">
                    <label className="text-xs font-medium text-[#57534E] block">
                      Chỗ trống {b.index + 1}
                      {showHint && (
                        <span className="ml-1.5 text-[#B91C1C]">({b.answerPinyin})</span>
                      )}
                    </label>
                    <input
                      type="text"
                      value={typedByBlank[b.index] ?? ''}
                      disabled={checked}
                      onFocus={() => setActiveBlankIdx(b.index)}
                      onChange={(e) =>
                        setTypedByBlank((prev) => ({ ...prev, [b.index]: e.target.value }))
                      }
                      placeholder="Nhập Hán tự hoặc Pinyin..."
                      className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white border border-[#D6D3D1] rounded-lg text-[#1C1917] placeholder:text-[#A8A29E] focus:outline-none focus:border-[#B91C1C] disabled:bg-[#F5F5F4]"
                    />
                  </div>
                ))}
              </div>

              {!checked && (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setShowHint((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs text-[#57534E] hover:text-[#1C1917] font-medium cursor-pointer"
                  >
                    <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
                    {showHint ? 'Ẩn gợi ý Pinyin' : 'Xem gợi ý Pinyin tất cả chỗ trống'}
                  </button>

                  <button
                    type="submit"
                    disabled={!allTypedFilled}
                    className="px-5 py-2.5 text-sm font-medium text-white bg-[#B91C1C] hover:bg-[#991B1B] disabled:bg-[#D6D3D1] disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Kiểm tra câu
                  </button>
                </div>
              )}
            </form>
          )}

          {/* Feedback area */}
          {checked && (
            <div className="mt-6 pt-5 border-t border-[#E7E5E4] flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-2.5 max-w-xl">
                {isCurrentAllCorrect ? (
                  <CheckCircle2 className="w-5 h-5 text-[#047857] shrink-0 mt-0.5" aria-hidden="true" />
                ) : (
                  <XCircle className="w-5 h-5 text-[#B91C1C] shrink-0 mt-0.5" aria-hidden="true" />
                )}
                <div className="text-sm space-y-1">
                  <p className={`font-semibold ${isCurrentAllCorrect ? 'text-[#047857]' : 'text-[#B91C1C]'}`}>
                    {isCurrentAllCorrect
                      ? 'Chính xác tất cả chỗ trống'
                      : `Đáp án chuẩn: ${currentBlanks
                          .map((b) => `(${b.index + 1}) ${b.answerHanzi} [${b.answerPinyin}]`)
                          .join(' · ')}`}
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
