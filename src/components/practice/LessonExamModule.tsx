import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, RotateCcw, XCircle } from 'lucide-react';
import type {
  AnswerOrderMode,
  LessonData,
  MatchingPair,
  MatchingSet,
  QuizQuestion,
  ReadingQuestion,
  SentenceBlank,
  SentenceQuestion,
} from '../../types/hanzi';
import { orderOptions } from '../../utils/optionsOrder';

interface LessonExamModuleProps {
  lesson: LessonData;
  answerOrderMode: AnswerOrderMode;
  onChangeAnswerOrderMode: (mode: AnswerOrderMode) => void;
  onCompleteExam: (correct: number, total: number) => void;
}

type ExamItem =
  | { kind: 'quiz'; data: QuizQuestion }
  | { kind: 'sentence'; data: SentenceQuestion }
  | { kind: 'matching'; data: MatchingSet }
  | { kind: 'reading'; data: ReadingQuestion };

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function getSentenceBlanks(sq: SentenceQuestion): SentenceBlank[] {
  if (sq.blanks && sq.blanks.length > 0) return sq.blanks;
  return [
    {
      index: 0,
      answerHanzi: sq.answerHanzi,
      answerPinyin: sq.answerPinyin,
      acceptedInputs: sq.acceptedInputs,
      options: sq.options,
    },
  ];
}

export function LessonExamModule({
  lesson,
  answerOrderMode,
  onChangeAnswerOrderMode,
  onCompleteExam,
}: LessonExamModuleProps) {
  const [attemptSeed, setAttemptSeed] = useState(0);

  const items: ExamItem[] = useMemo(() => {
    const quizItems: ExamItem[] = lesson.quizQuestions.map((q) => ({
      kind: 'quiz',
      data: {
        ...q,
        options: orderOptions(q.options, (opt) => opt === q.answer, answerOrderMode),
      },
    }));

    const sentenceItems: ExamItem[] = lesson.sentenceQuestions.map((sq) => {
      const blanks = getSentenceBlanks(sq).map((b) => ({
        ...b,
        options: orderOptions(b.options, (o) => o.hanzi === b.answerHanzi, answerOrderMode),
      }));
      return {
        kind: 'sentence',
        data: { ...sq, blanks },
      };
    });

    const matchItems: ExamItem[] = lesson.matchingSets.map((data) => ({
      kind: 'matching',
      data,
    }));

    const readingItems: ExamItem[] = (lesson.readingPassage?.questions ?? []).map((rq) => ({
      kind: 'reading',
      data: {
        ...rq,
        options: orderOptions(rq.options, (opt) => opt === rq.answer, answerOrderMode),
      },
    }));

    return [...quizItems, ...sentenceItems, ...matchItems, ...readingItems];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lesson, answerOrderMode, attemptSeed]);

  const [stepIndex, setStepIndex] = useState(0);
  const [scoreByIndex, setScoreByIndex] = useState<Record<number, boolean>>({});
  const [selectedChoice, setSelectedChoice] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);

  // Multi-blank sentence state in exam
  const [activeBlankIdx, setActiveBlankIdx] = useState(0);
  const [sentenceSelections, setSentenceSelections] = useState<Record<number, string>>({});
  const [sentenceChecked, setSentenceChecked] = useState(false);

  // Matching sub-state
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
    setActiveBlankIdx(0);
    setSentenceSelections({});
    setSentenceChecked(false);
    setFinished(false);
  }, [lesson.id, answerOrderMode, attemptSeed]);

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
      setActiveBlankIdx(0);
      setSentenceSelections({});
      setSentenceChecked(false);
    }
  }, [stepIndex, currentItem]);

  const handleSelectSimple = (opt: string, answer: string) => {
    if (selectedChoice !== null) return;
    setSelectedChoice(opt);
    setScoreByIndex((prev) => ({
      ...prev,
      [stepIndex]: opt === answer,
    }));
  };

  const handlePickSentenceOption = (hanzi: string) => {
    if (sentenceChecked || currentItem?.kind !== 'sentence') return;
    const blanks = getSentenceBlanks(currentItem.data);
    const nextSel = { ...sentenceSelections, [activeBlankIdx]: hanzi };
    setSentenceSelections(nextSel);

    if (blanks.length === 1) {
      setSentenceChecked(true);
      setScoreByIndex((prev) => ({
        ...prev,
        [stepIndex]: hanzi === blanks[0].answerHanzi,
      }));
      return;
    }

    const nextEmpty = blanks.find((b) => nextSel[b.index] === undefined);
    if (nextEmpty) {
      setActiveBlankIdx(nextEmpty.index);
    } else {
      const allRight = blanks.every((b) => nextSel[b.index] === b.answerHanzi);
      setSentenceChecked(true);
      setScoreByIndex((prev) => ({
        ...prev,
        [stepIndex]: allRight,
      }));
    }
  };

  const handleMatchRight = (rightId: string) => {
    if (currentItem?.kind !== 'matching' || !mSelectedLeft || mMatched.includes(rightId)) return;
    if (mSelectedLeft === rightId) {
      const next = [...mMatched, rightId];
      setMMatched(next);
      setMSelectedLeft(null);
      if (next.length === currentItem.data.pairs.length) {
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
      : currentItem?.kind === 'sentence'
        ? sentenceChecked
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
    setAttemptSeed((s) => s + 1);
  };

  const sectionLabel =
    currentItem?.kind === 'quiz'
      ? 'Phần 1 · Trắc nghiệm từ vựng'
      : currentItem?.kind === 'sentence'
        ? 'Phần 2 · Hoàn chỉnh câu (1–3 chỗ trống)'
        : currentItem?.kind === 'matching'
          ? 'Phần 3 · Nối từ Hán tự'
          : 'Phần 4 · Đọc hiểu văn bản';

  const totalCorrect = Object.values(scoreByIndex).filter(Boolean).length;
  const readingCount = lesson.readingPassage?.questions.length ?? 0;

  let blankRunIdx = 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-[#E7E5E4]">
        <div>
          <p className="text-sm font-semibold text-[#1C1917]">
            Đề kiểm tra tổng hợp — {lesson.title}
          </p>
          <p className="text-xs text-[#57534E] mt-0.5 tabular-nums">
            Tổng {items.length} câu (chuẩn ≤ 20 câu/bài: {lesson.quizQuestions.length} trắc nghiệm ·{' '}
            {lesson.sentenceQuestions.length} điền câu · {lesson.matchingSets.length} nối từ ·{' '}
            {readingCount} đọc hiểu)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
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

          <div className="text-sm text-[#57534E] tabular-nums">
            {finished
              ? `Hoàn thành · ${totalCorrect}/${items.length}`
              : `Câu ${stepIndex + 1} / ${items.length}`}
          </div>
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

          <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-4 py-5 border-y border-[#E7E5E4] text-left">
            <div>
              <p className="text-xs text-[#78716C]">Trắc nghiệm</p>
              <p className="mt-1 text-lg font-semibold text-[#1C1917] tabular-nums">
                {items.filter((it, idx) => it.kind === 'quiz' && scoreByIndex[idx]).length} /{' '}
                {lesson.quizQuestions.length}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#78716C]">Hoàn chỉnh câu</p>
              <p className="mt-1 text-lg font-semibold text-[#1C1917] tabular-nums">
                {items.filter((it, idx) => it.kind === 'sentence' && scoreByIndex[idx]).length} /{' '}
                {lesson.sentenceQuestions.length}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#78716C]">Nối từ</p>
              <p className="mt-1 text-lg font-semibold text-[#1C1917] tabular-nums">
                {items.filter((it, idx) => it.kind === 'matching' && scoreByIndex[idx]).length} /{' '}
                {lesson.matchingSets.length}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#78716C]">Đọc hiểu</p>
              <p className="mt-1 text-lg font-semibold text-[#1C1917] tabular-nums">
                {items.filter((it, idx) => it.kind === 'reading' && scoreByIndex[idx]).length} /{' '}
                {readingCount}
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
                {currentItem.data.options.map((opt, idx) => {
                  const revealed = selectedChoice !== null;
                  const isRight = opt === currentItem.data.answer;
                  const isSelected = selectedChoice === opt;
                  let cls = 'border-[#D6D3D1] bg-white text-[#1C1917] hover:border-[#1C1917]';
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
                      onClick={() => handleSelectSimple(opt, currentItem.data.answer)}
                      className={`min-h-[56px] px-4 py-3 text-left rounded-lg border transition-colors flex items-center justify-between ${
                        revealed ? 'cursor-default' : 'cursor-pointer'
                      } ${cls}`}
                    >
                      <span className="flex items-center gap-2.5">
                        <span className="text-xs font-mono text-[#78716C]">
                          {String.fromCharCode(65 + idx)}.
                        </span>
                        <span
                          className={
                            currentItem.data.direction.endsWith('hanzi')
                              ? 'font-hanzi text-2xl font-medium'
                              : 'text-base font-medium'
                          }
                        >
                          {opt}
                        </span>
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
              {(() => {
                const blanks = getSentenceBlanks(currentItem.data);
                const activeBlank = blanks[activeBlankIdx] ?? blanks[0];
                return (
                  <>
                    <p className="text-sm text-[#57534E]">
                      {currentItem.data.contextVi} ({blanks.length} chỗ trống)
                    </p>
                    <div className="mt-5 py-6 px-4 bg-[#FAFAF9] border border-[#E7E5E4] rounded-xl flex flex-wrap items-end justify-center gap-x-2 gap-y-4 leading-none">
                      {currentItem.data.segments.map((seg, i) => {
                        if (seg.isBlank) {
                          const bIdx = seg.blankIndex ?? blankRunIdx++;
                          const picked = sentenceSelections[bIdx];
                          const isThisRight = picked === seg.hanzi;
                          return (
                            <button
                              key={i}
                              type="button"
                              disabled={sentenceChecked}
                              onClick={() => setActiveBlankIdx(bIdx)}
                              className="inline-flex flex-col items-center mx-1"
                            >
                              <span className="text-xs h-4 mb-1 text-[#B91C1C]">
                                {sentenceChecked ? seg.pinyin : `Ô ${bIdx + 1}`}
                              </span>
                              <span
                                className={`min-w-[68px] px-3 py-1 rounded-lg border-2 font-hanzi text-2xl sm:text-3xl text-center ${
                                  sentenceChecked
                                    ? isThisRight
                                      ? 'border-[#047857] bg-[#ECFDF5] text-[#065F46]'
                                      : 'border-[#B91C1C] bg-[#FEF2F2] text-[#991B1B]'
                                    : activeBlankIdx === bIdx
                                      ? 'border-[#B91C1C] bg-white text-[#1C1917] ring-2 ring-[#B91C1C]/20'
                                      : 'border-dashed border-[#B91C1C]/60 bg-white text-[#57534E]'
                                }`}
                              >
                                {sentenceChecked ? seg.hanzi : picked || `(${bIdx + 1})`}
                              </span>
                            </button>
                          );
                        }
                        return (
                          <span key={i} className="inline-flex flex-col items-center">
                            <span className="text-xs h-4 mb-1 text-[#78716C]">{seg.pinyin}</span>
                            <span className="font-hanzi text-2xl sm:text-3xl text-[#1C1917] py-1">
                              {seg.hanzi}
                            </span>
                          </span>
                        );
                      })}
                    </div>

                    {blanks.length > 1 && !sentenceChecked && (
                      <p className="mt-4 text-xs font-medium text-[#57534E]">
                        Đang điền Chỗ trống {activeBlankIdx + 1} / {blanks.length}:
                      </p>
                    )}

                    <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {activeBlank.options.map((opt, idx) => {
                        const isRight = opt.hanzi === activeBlank.answerHanzi;
                        const isSelected = sentenceSelections[activeBlankIdx] === opt.hanzi;
                        let cls = 'border-[#D6D3D1] bg-white text-[#1C1917] hover:border-[#1C1917]';
                        if (sentenceChecked) {
                          if (isRight) cls = 'border-[#047857] bg-[#ECFDF5] text-[#065F46]';
                          else if (isSelected) cls = 'border-[#B91C1C] bg-[#FEF2F2] text-[#991B1B]';
                          else cls = 'border-[#E7E5E4] bg-[#FAFAF9] text-[#A8A29E]';
                        } else if (isSelected) {
                          cls = 'border-[#B91C1C] bg-[#FEF2F2]/60 text-[#1C1917]';
                        }

                        return (
                          <button
                            key={opt.hanzi}
                            type="button"
                            disabled={sentenceChecked}
                            onClick={() => handlePickSentenceOption(opt.hanzi)}
                            className={`min-h-[64px] px-3 py-2.5 rounded-lg border transition-colors flex flex-col items-center justify-center relative ${
                              sentenceChecked ? 'cursor-default' : 'cursor-pointer'
                            } ${cls}`}
                          >
                            <span className="absolute top-1 left-2 text-[11px] font-mono text-[#78716C]">
                              {String.fromCharCode(65 + idx)}
                            </span>
                            <span className="font-hanzi text-2xl font-medium">{opt.hanzi}</span>
                            <span className="text-xs text-[#57534E]">{opt.pinyin}</span>
                          </button>
                        );
                      })}
                    </div>
                  </>
                );
              })()}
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

          {currentItem.kind === 'reading' && lesson.readingPassage && (
            <div className="mt-4 space-y-5">
              <div className="p-4 bg-[#FAFAF9] border border-[#E7E5E4] rounded-xl space-y-2">
                <p className="text-xs font-semibold text-[#78716C]">{lesson.readingPassage.title}</p>
                {lesson.readingPassage.lines.map((line, lIdx) => (
                  <p key={lIdx} className="font-hanzi text-lg text-[#1C1917] leading-relaxed">
                    {line.speaker && (
                      <span className="font-sans text-xs font-semibold text-[#B91C1C] mr-2">
                        {line.speaker}:
                      </span>
                    )}
                    {line.segments.map((s) => s.hanzi).join('')}
                  </p>
                ))}
              </div>

              <div>
                <p className="text-base font-semibold text-[#1C1917]">{currentItem.data.question}</p>
                <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {currentItem.data.options.map((opt, idx) => {
                    const revealed = selectedChoice !== null;
                    const isRight = opt === currentItem.data.answer;
                    const isSelected = selectedChoice === opt;
                    let cls = 'border-[#D6D3D1] bg-white text-[#1C1917] hover:border-[#1C1917]';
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
                        onClick={() => handleSelectSimple(opt, currentItem.data.answer)}
                        className={`min-h-[52px] px-4 py-2.5 text-left text-sm rounded-lg border transition-colors flex items-center justify-between gap-2 ${
                          revealed ? 'cursor-default' : 'cursor-pointer'
                        } ${cls}`}
                      >
                        <span className="flex items-start gap-2">
                          <span className="font-mono text-xs text-[#78716C] mt-0.5">
                            {String.fromCharCode(65 + idx)}.
                          </span>
                          <span>{opt}</span>
                        </span>
                        {revealed && isRight && (
                          <CheckCircle2 className="w-4 h-4 text-[#047857] shrink-0" aria-hidden="true" />
                        )}
                        {revealed && isSelected && !isRight && (
                          <XCircle className="w-4 h-4 text-[#B91C1C] shrink-0" aria-hidden="true" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {isCurrentAnswered && (
            <div className="mt-6 pt-5 border-t border-[#E7E5E4] flex flex-wrap items-center justify-between gap-4">
              <div className="text-sm max-w-xl">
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
                {currentItem.kind === 'reading' && (
                  <p className="text-[#57534E]">{currentItem.data.explanation}</p>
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
