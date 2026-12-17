import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, RotateCcw, XCircle } from 'lucide-react';
import type {
  LessonData,
  MatchingPair,
  MatchingSet,
  QuizQuestion,
  SentenceQuestion,
} from '../../types/hanzi';

interface LessonExamModuleProps {
  lesson: LessonData;
  onCompleteExam: (correct: number, total: number) => void;
}

type ExamItem =
  | { kind: 'quiz'; data: QuizQuestion }
  | { kind: 'sentence'; data: SentenceQuestion }
  | { kind: 'matching'; data: MatchingSet };

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function LessonExamModule({ lesson, onCompleteExam }: LessonExamModuleProps) {
  const items: ExamItem[] = useMemo(() => {
    return [
      ...lesson.quizQuestions.map((data) => ({ kind: 'quiz' as const, data })),
      ...lesson.sentenceQuestions.map((data) => ({ kind: 'sentence' as const, data })),
      ...lesson.matchingSets.map((data) => ({ kind: 'matching' as const, data })),
    ];
  }, [lesson]);

  const [stepIndex, setStepIndex] = useState(0);
  const [scoreByIndex, setScoreByIndex] = useState<Record<number, boolean>>({});
  const [selectedChoice, setSelectedChoice] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);

  // Matching sub-state when current item is kind === 'matching'
  const [mLeft, setMLeft] = useState<MatchingPair[]>([]);
  const [mRight, setMRight] = useState<MatchingPair[]>([]);
  const [mSelectedLeft, setMSelectedLeft] = useState<string | null>(null);
  const [mMatched, setMMatched] = useState<string[]>([]);
  const [mMistakes, setMMistakes] = useState(0);
  const [mWrongFlash, setMWrongFlash] = useState(false);

  const currentItem = items[stepIndex];

  useEffect(() => {
    setStepIndex(0);
    setScoreByIndex({});
    setSelectedChoice(null);
    setFinished(false);
  }, [lesson.id]);

  useEffect(() => {
    if (currentItem?.kind === 'matching') {
      setMLeft(shuffle(currentItem.data.pairs));
      setMRight(shuffle(currentItem.data.pairs));
      setMSelectedLeft(null);
      setMMatched([]);
      setMMistakes(0);
      setMWrongFlash(false);
    } else {
      setSelectedChoice(null);
    }
  }, [stepIndex, currentItem]);

  const handleSelectQuiz = (opt: string) => {
    if (selectedChoice !== null || currentItem?.kind !== 'quiz') return;
    setSelectedChoice(opt);
    setScoreByIndex((prev) => ({
      ...prev,
      [stepIndex]: opt === currentItem.data.answer,
    }));
  };

  const handleSelectSentence = (hanzi: string) => {
    if (selectedChoice !== null || currentItem?.kind !== 'sentence') return;
    setSelectedChoice(hanzi);
    setScoreByIndex((prev) => ({
      ...prev,
      [stepIndex]: hanzi === currentItem.data.answerHanzi,
    }));
  };

  const handleMatchRight = (rightId: string) => {
    if (currentItem?.kind !== 'matching' || !mSelectedLeft || mMatched.includes(rightId)) return;
    if (mSelectedLeft === rightId) {
      const next = [...mMatched, rightId];
      setMMatched(next);
      setMSelectedLeft(null);
      if (next.length === currentItem.data.pairs.length) {
        // Considered passed if completed with at most 2 slips
        setScoreByIndex((prev) => ({
          ...prev,
          [stepIndex]: mMistakes <= 2,
        }));
      }
    } else {
      setMMistakes((m) => m + 1);
      setMWrongFlash(true);
      setTimeout(() => {
        setMWrongFlash(false);
        setMSelectedLeft(null);
      }, 500);
    }
  };

  const isCurrentAnswered =
    currentItem?.kind === 'matching'
      ? mMatched.length === currentItem.data.pairs.length
      : selectedChoice !== null;

  const handleNext = () => {
    if (stepIndex + 1 >= items.length) {
      const totalRight = Object.values(scoreByIndex).filter(Boolean).length;
      setFinished(true);
      onCompleteExam(totalRight, items.length);
    } else {
      setStepIndex((i) => i + 1);
    }
  };

  const resetExam = () => {
    setStepIndex(0);
    setScoreByIndex({});
    setSelectedChoice(null);
    setFinished(false);
  };

  const sectionLabel =
    currentItem?.kind === 'quiz'
      ? 'Phần 1 · Trắc nghiệm từ vựng'
      : currentItem?.kind === 'sentence'
        ? 'Phần 2 · Hoàn chỉnh câu có chú thích Pinyin'
        : 'Phần 3 · Nối từ Hán tự';

  const totalCorrect = Object.values(scoreByIndex).filter(Boolean).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-[#E7E5E4]">
        <div>
          <p className="text-sm font-semibold text-[#1C1917]">
            Đề kiểm tra tổng hợp — {lesson.title}
          </p>
          <p className="text-xs text-[#57534E] mt-0.5 tabular-nums">
            Tổng cộng {items.length} câu hỏi (chuẩn tối đa 20 câu/bài: {lesson.quizQuestions.length} trắc nghiệm ·{' '}
            {lesson.sentenceQuestions.length} điền câu · {lesson.matchingSets.length} lượt nối từ)
          </p>
        </div>
        <div className="text-sm text-[#57534E] tabular-nums">
          {finished
            ? `Hoàn thành · ${totalCorrect}/${items.length} đạt`
            : `Câu ${stepIndex + 1} / ${items.length}`}
        </div>
      </div>

      <div className="w-full h-1.5 bg-[#E7E5E4] rounded-full overflow-hidden">
        <div
          className="h-full bg-[#B91C1C] transition-all duration-200"
          style={{
            width: `${
              items.length === 0
                ? 0
                : finished
                  ? 100
                  : ((stepIndex + (isCurrentAnswered ? 1 : 0)) / items.length) * 100
            }%`,
          }}
        />
      </div>

      {finished ? (
        <div className="bg-white border border-[#E7E5E4] rounded-xl p-8 max-w-2xl mx-auto text-center">
          <p className="text-xs font-medium text-[#78716C]">Kết quả đề tổng hợp</p>
          <p className="mt-2 text-5xl font-bold text-[#1C1917] tabular-nums">
            {totalCorrect} / {items.length}
          </p>
          <p className="mt-2 text-sm text-[#57534E] tabular-nums">
            Tỷ lệ đạt: {Math.round((totalCorrect / Math.max(1, items.length)) * 100)}%
          </p>

          <div className="mt-6 grid grid-cols-3 gap-4 py-5 border-y border-[#E7E5E4] text-left">
            <div>
              <p className="text-xs text-[#78716C]">Trắc nghiệm</p>
              <p className="mt-1 text-lg font-semibold text-[#1C1917] tabular-nums">
                {
                  items.filter((it, idx) => it.kind === 'quiz' && scoreByIndex[idx]).length
                }{' '}
                / {lesson.quizQuestions.length}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#78716C]">Hoàn chỉnh câu</p>
              <p className="mt-1 text-lg font-semibold text-[#1C1917] tabular-nums">
                {
                  items.filter((it, idx) => it.kind === 'sentence' && scoreByIndex[idx]).length
                }{' '}
                / {lesson.sentenceQuestions.length}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#78716C]">Nối từ Hán tự</p>
              <p className="mt-1 text-lg font-semibold text-[#1C1917] tabular-nums">
                {
                  items.filter((it, idx) => it.kind === 'matching' && scoreByIndex[idx]).length
                }{' '}
                / {lesson.matchingSets.length}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={resetExam}
            className="mt-7 inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#B91C1C] hover:bg-[#991B1B] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            Làm lại đề tổng hợp
          </button>
        </div>
      ) : currentItem ? (
        <div className="bg-white border border-[#E7E5E4] rounded-xl p-6 sm:p-8 max-w-3xl mx-auto">
          <p className="text-xs font-medium text-[#B91C1C]">{sectionLabel}</p>

          {currentItem.kind === 'quiz' && (
            <div className="mt-4">
              <p className="text-sm text-[#57534E]">{currentItem.data.promptSub}</p>
              <div
                className={`mt-3 text-[#1C1917] ${
                  currentItem.data.direction.startsWith('hanzi')
                    ? 'font-hanzi text-5xl font-medium'
                    : 'text-3xl font-semibold'
                }`}
              >
                {currentItem.data.prompt}
              </div>

              <div className="mt-7 grid grid-cols-1 sm:grid-cols-2 gap-3">
                {currentItem.data.options.map((opt) => {
                  const revealed = selectedChoice !== null;
                  const isRight = opt === currentItem.data.answer;
                  const isSelected = selectedChoice === opt;
                  let cls =
                    'border-[#D6D3D1] bg-white text-[#1C1917] hover:border-[#1C1917]';
                  if (revealed) {
                    if (isRight) cls = 'border-[#047857] bg-[#ECFDF5] text-[#065F46]';
                    else if (isSelected) cls = 'border-[#B91C1C] bg-[#FEF2F2] text-[#991B1B]';
                    else cls = 'border-[#E7E5E4] bg-[#FAFAF9] text-[#A8A29E]';
                  }

                  return (
                    <button
                      key={opt}
                      type="button"
                      disabled={revealed}
                      onClick={() => handleSelectQuiz(opt)}
                      className={`min-h-[56px] px-4 py-3 text-left rounded-lg border transition-colors flex items-center justify-between ${
                        revealed ? 'cursor-default' : 'cursor-pointer'
                      } ${cls}`}
                    >
                      <span
                        className={
                          currentItem.data.direction.endsWith('hanzi')
                            ? 'font-hanzi text-2xl font-medium'
                            : 'text-base font-medium'
                        }
                      >
                        {opt}
                      </span>
                      {revealed && isRight && (
                        <CheckCircle2 className="w-4 h-4 text-[#047857]" aria-hidden="true" />
                      )}
                      {revealed && isSelected && !isRight && (
                        <XCircle className="w-4 h-4 text-[#B91C1C]" aria-hidden="true" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {currentItem.kind === 'sentence' && (
            <div className="mt-4">
              <p className="text-sm text-[#57534E]">{currentItem.data.contextVi}</p>
              <div className="mt-5 py-6 px-4 bg-[#FAFAF9] border border-[#E7E5E4] rounded-xl flex flex-wrap items-end justify-center gap-x-2 gap-y-4 leading-none">
                {currentItem.data.segments.map((seg, i) => {
                  if (seg.isBlank) {
                    const revealed = selectedChoice !== null;
                    return (
                      <span key={i} className="inline-flex flex-col items-center mx-1">
                        <span className="text-xs h-4 mb-1 text-[#B91C1C]">
                          {revealed ? seg.pinyin : '···'}
                        </span>
                        <span
                          className={`min-w-[68px] px-3 py-1 rounded-lg border-2 font-hanzi text-3xl text-center ${
                            revealed
                              ? scoreByIndex[stepIndex]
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
                  return (
                    <span key={i} className="inline-flex flex-col items-center">
                      <span className="text-xs h-4 mb-1 text-[#78716C]">{seg.pinyin}</span>
                      <span className="font-hanzi text-3xl text-[#1C1917] py-1">{seg.hanzi}</span>
                    </span>
                  );
                })}
              </div>

              <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-3">
                {currentItem.data.options.map((opt) => {
                  const revealed = selectedChoice !== null;
                  const isRight = opt.hanzi === currentItem.data.answerHanzi;
                  const isSelected = selectedChoice === opt.hanzi;
                  let cls =
                    'border-[#D6D3D1] bg-white text-[#1C1917] hover:border-[#1C1917]';
                  if (revealed) {
                    if (isRight) cls = 'border-[#047857] bg-[#ECFDF5] text-[#065F46]';
                    else if (isSelected) cls = 'border-[#B91C1C] bg-[#FEF2F2] text-[#991B1B]';
                    else cls = 'border-[#E7E5E4] bg-[#FAFAF9] text-[#A8A29E]';
                  }

                  return (
                    <button
                      key={opt.hanzi}
                      type="button"
                      disabled={revealed}
                      onClick={() => handleSelectSentence(opt.hanzi)}
                      className={`min-h-[64px] px-3 py-2.5 rounded-lg border transition-colors flex flex-col items-center justify-center ${
                        revealed ? 'cursor-default' : 'cursor-pointer'
                      } ${cls}`}
                    >
                      <span className="font-hanzi text-2xl font-medium">{opt.hanzi}</span>
                      <span className="text-xs text-[#57534E]">{opt.pinyin}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {currentItem.kind === 'matching' && (
            <div className="mt-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-[#57534E]">
                <span>{currentItem.data.title} — Chọn chữ Hán bên trái rồi chọn nghĩa đúng bên phải</span>
                <span className="tabular-nums">
                  {mMatched.length}/{currentItem.data.pairs.length} cặp · Lỗi: {mMistakes}
                </span>
              </div>
              {mWrongFlash && (
                <p className="mt-2 text-xs font-medium text-[#B91C1C]">
                  Chưa khớp — hãy chọn lại cặp đúng.
                </p>
              )}
              <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2.5">
                  {mLeft.map((pair) => {
                    const matched = mMatched.includes(pair.id);
                    const selected = mSelectedLeft === pair.id;
                    return (
                      <button
                        key={pair.id}
                        type="button"
                        disabled={matched}
                        onClick={() => setMSelectedLeft(pair.id)}
                        className={`w-full min-h-[54px] px-4 py-2.5 rounded-lg border text-left flex items-center justify-between transition-colors ${
                          matched
                            ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46] cursor-default'
                            : selected
                              ? 'border-[#B91C1C] bg-[#FEF2F2] text-[#1C1917] cursor-pointer'
                              : 'border-[#D6D3D1] bg-white hover:border-[#1C1917] cursor-pointer'
                        }`}
                      >
                        <span className="font-hanzi text-2xl">{pair.hanzi}</span>
                        {matched && <CheckCircle2 className="w-4 h-4 text-[#047857]" aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
                <div className="space-y-2.5">
                  {mRight.map((pair) => {
                    const matched = mMatched.includes(pair.id);
                    return (
                      <button
                        key={pair.id}
                        type="button"
                        disabled={matched || !mSelectedLeft}
                        onClick={() => handleMatchRight(pair.id)}
                        className={`w-full min-h-[54px] px-4 py-2.5 rounded-lg border text-left flex items-center justify-between transition-colors ${
                          matched
                            ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46] cursor-default'
                            : mSelectedLeft
                              ? 'border-[#D6D3D1] bg-white hover:border-[#1C1917] cursor-pointer'
                              : 'border-[#E7E5E4] bg-[#FAFAF9] text-[#57534E] cursor-not-allowed'
                        }`}
                      >
                        <span className="text-sm font-medium">{pair.meaningVi}</span>
                        {matched && <CheckCircle2 className="w-4 h-4 text-[#047857]" aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {isCurrentAnswered && (
            <div className="mt-6 pt-5 border-t border-[#E7E5E4] flex items-center justify-between gap-4">
              <div className="text-sm">
                {currentItem.kind === 'sentence' && (
                  <p className="text-[#57534E]">
                    Dịch nghĩa: <strong className="text-[#1C1917]">{currentItem.data.translationVi}</strong>
                  </p>
                )}
                {currentItem.kind === 'quiz' && (
                  <p className="text-[#57534E]">
                    <span className="font-hanzi text-base text-[#1C1917] mr-1.5">
                      {currentItem.data.hanzi}
                    </span>
                    <span className="text-[#B91C1C] font-medium mr-1.5">{currentItem.data.pinyin}</span>
                    · {currentItem.data.meaningVi}
                  </p>
                )}
                {currentItem.kind === 'matching' && (
                  <p className="text-[#047857] font-medium">
                    Đã nối xong toàn bộ {currentItem.data.pairs.length} cặp từ.
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={handleNext}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-medium text-white bg-[#1C1917] hover:bg-[#292524] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {stepIndex + 1 >= items.length ? 'Hoàn thành đề' : 'Câu tiếp theo'}
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
