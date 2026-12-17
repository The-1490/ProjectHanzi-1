import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Languages,
  RotateCcw,
  Square,
  Volume2,
  XCircle,
} from 'lucide-react';
import type { AnswerOrderMode, ReadingPassage } from '../../types/hanzi';
import { orderOptions } from '../../utils/optionsOrder';
import {
  speakChinese,
  speakChineseSequence,
  stopChineseSpeech,
} from '../../utils/speech';

interface ReadingComprehensionModuleProps {
  lessonNumber: number;
  passage: ReadingPassage;
  answerOrderMode: AnswerOrderMode;
  onChangeAnswerOrderMode: (mode: AnswerOrderMode) => void;
  onComplete?: (correct: number, total: number) => void;
}

export function ReadingComprehensionModule({
  lessonNumber,
  passage,
  answerOrderMode,
  onChangeAnswerOrderMode,
  onComplete,
}: ReadingComprehensionModuleProps) {
  const [showPinyin, setShowPinyin] = useState(true);
  const [showTranslation, setShowTranslation] = useState(false);
  const [playingLineIdx, setPlayingLineIdx] = useState<number | null>(null);
  const [isPlayingAll, setIsPlayingAll] = useState(false);

  const [selectedByQ, setSelectedByQ] = useState<Record<string, string>>({});
  const [orderedOptionsByQ, setOrderedOptionsByQ] = useState<Record<string, string[]>>({});
  const [hasReported, setHasReported] = useState(false);

  useEffect(() => {
    stopChineseSpeech();
    setPlayingLineIdx(null);
    setIsPlayingAll(false);
    setSelectedByQ({});
    setHasReported(false);

    const nextMap: Record<string, string[]> = {};
    for (const q of passage.questions) {
      nextMap[q.id] = orderOptions(q.options, (opt) => opt === q.answer, answerOrderMode);
    }
    setOrderedOptionsByQ(nextMap);

    return () => {
      stopChineseSpeech();
    };
  }, [lessonNumber, passage, answerOrderMode]);

  const answeredCount = Object.keys(selectedByQ).length;
  const correctCount = useMemo(() => {
    return passage.questions.reduce(
      (acc, q) => (selectedByQ[q.id] === q.answer ? acc + 1 : acc),
      0
    );
  }, [passage.questions, selectedByQ]);

  const handleSelectOption = (questionId: string, option: string) => {
    if (selectedByQ[questionId]) return;
    const next = { ...selectedByQ, [questionId]: option };
    setSelectedByQ(next);
    if (Object.keys(next).length === passage.questions.length && !hasReported) {
      setHasReported(true);
      const right = passage.questions.reduce(
        (acc, q) => (next[q.id] === q.answer ? acc + 1 : acc),
        0
      );
      onComplete?.(right, passage.questions.length);
    }
  };

  const handlePlayAll = () => {
    if (isPlayingAll) {
      stopChineseSpeech();
      setIsPlayingAll(false);
      setPlayingLineIdx(null);
      return;
    }
    const lineTexts = passage.lines.map((l) => l.segments.map((s) => s.hanzi).join(''));
    setIsPlayingAll(true);
    speakChineseSequence(lineTexts, {
      rate: 0.92,
      onLineStart: (idx) => setPlayingLineIdx(idx),
      onDone: () => {
        setIsPlayingAll(false);
        setPlayingLineIdx(null);
      },
    });
  };

  const handleResetQuestions = () => {
    setSelectedByQ({});
    setHasReported(false);
    const nextMap: Record<string, string[]> = {};
    for (const q of passage.questions) {
      nextMap[q.id] = orderOptions(q.options, (opt) => opt === q.answer, answerOrderMode);
    }
    setOrderedOptionsByQ(nextMap);
  };

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-[#E7E5E4]">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handlePlayAll}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              isPlayingAll
                ? 'bg-[#1C1917] text-white'
                : 'bg-[#B91C1C] text-white hover:bg-[#991B1B]'
            }`}
          >
            {isPlayingAll ? (
              <Square className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            {isPlayingAll ? 'Dừng đọc' : 'Nghe cả bài đọc'}
          </button>

          <button
            type="button"
            onClick={() => setShowPinyin((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#D6D3D1] bg-white text-[#44403C] hover:border-[#A8A29E] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {showPinyin ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            {showPinyin ? 'Ẩn Pinyin' : 'Hiện Pinyin'}
          </button>

          <button
            type="button"
            onClick={() => setShowTranslation((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#D6D3D1] bg-white text-[#44403C] hover:border-[#A8A29E] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Languages className="w-3.5 h-3.5" aria-hidden="true" />
            {showTranslation ? 'Ẩn bản dịch Việt' : 'Hiện bản dịch Việt'}
          </button>
        </div>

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
      </div>

      {/* Reading Passage Card */}
      <article className="bg-white border border-[#E7E5E4] rounded-xl p-6 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#F5F5F4]">
          <div>
            <p className="text-xs font-medium text-[#78716C]">
              {passage.type === 'dialogue' ? 'Đoạn hội thoại đọc hiểu' : 'Đoạn văn ngắn đọc hiểu'}
            </p>
            <h3 className="mt-0.5 text-lg font-bold text-[#1C1917]">{passage.title}</h3>
          </div>
          <span className="text-xs text-[#78716C]">
            100% từ vựng trong giáo trình
          </span>
        </div>

        <div className="space-y-4">
          {passage.lines.map((line, lineIdx) => {
            const rawChinese = line.segments.map((s) => s.hanzi).join('');
            const isHighlighted = playingLineIdx === lineIdx;
            return (
              <div
                key={lineIdx}
                className={`p-4 rounded-xl border transition-colors ${
                  isHighlighted
                    ? 'border-[#B91C1C]/40 bg-[#FEF2F2]/40'
                    : 'border-[#F5F5F4] bg-[#FAFAF9]'
                }`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    {line.speaker && (
                      <span className="block text-xs font-semibold text-[#B91C1C] mb-1.5">
                        {line.speaker}
                      </span>
                    )}
                    <div className="flex flex-wrap items-end gap-x-1.5 gap-y-3 leading-none">
                      {line.segments.map((seg, segIdx) => (
                        <span key={segIdx} className="inline-flex flex-col items-center">
                          {showPinyin && (
                            <span className="text-[11px] text-[#78716C] h-3.5 mb-0.5">
                              {seg.pinyin}
                            </span>
                          )}
                          <span className="font-hanzi text-xl sm:text-2xl text-[#1C1917]">
                            {seg.hanzi}
                          </span>
                        </span>
                      ))}
                    </div>
                    {showTranslation && (
                      <p className="mt-2.5 text-sm text-[#57534E]">{line.translationVi}</p>
                    )}
                  </div>

                  <button
                    type="button"
                    aria-label="Nghe câu này"
                    onClick={() => {
                      setIsPlayingAll(false);
                      setPlayingLineIdx(lineIdx);
                      speakChinese(rawChinese, { rate: 0.92 }).then(() => setPlayingLineIdx(null));
                    }}
                    className="p-2 text-[#57534E] hover:text-[#1C1917] hover:bg-black/5 rounded-lg transition-colors cursor-pointer shrink-0"
                  >
                    <Volume2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </article>

      {/* Comprehension Questions */}
      <div className="bg-white border border-[#E7E5E4] rounded-xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E7E5E4]">
          <div>
            <h3 className="text-base font-bold text-[#1C1917]">Câu hỏi đọc hiểu văn bản</h3>
            <p className="text-xs text-[#57534E] mt-0.5 tabular-nums">
              Đã trả lời {answeredCount}/{passage.questions.length} · Đúng{' '}
              <strong className="text-[#047857]">{correctCount}</strong>
            </p>
          </div>
          {answeredCount > 0 && (
            <button
              type="button"
              onClick={handleResetQuestions}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#57534E] border border-[#D6D3D1] hover:text-[#1C1917] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Làm lại phần đọc hiểu
            </button>
          )}
        </div>

        <div className="space-y-6">
          {passage.questions.map((q, qIdx) => {
            const chosen = selectedByQ[q.id];
            const opts = orderedOptionsByQ[q.id] ?? q.options;
            const isRight = chosen === q.answer;

            return (
              <div
                key={q.id}
                className="pb-6 border-b border-[#F5F5F4] last:border-b-0 last:pb-0 space-y-3"
              >
                <p className="text-sm sm:text-base font-semibold text-[#1C1917]">
                  Câu {qIdx + 1}. {q.question}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {opts.map((opt, oIdx) => {
                    const revealed = chosen !== undefined;
                    const optIsRight = opt === q.answer;
                    const optIsSelected = chosen === opt;

                    let cls =
                      'border-[#D6D3D1] bg-white text-[#1C1917] hover:border-[#1C1917] hover:bg-[#FAFAF9]';
                    if (revealed) {
                      if (optIsRight) cls = 'border-[#047857] bg-[#ECFDF5] text-[#065F46]';
                      else if (optIsSelected) cls = 'border-[#B91C1C] bg-[#FEF2F2] text-[#991B1B]';
                      else cls = 'border-[#E7E5E4] bg-[#FAFAF9] text-[#A8A29E]';
                    }

                    return (
                      <button
                        key={opt}
                        type="button"
                        disabled={revealed}
                        onClick={() => handleSelectOption(q.id, opt)}
                        className={`min-h-[48px] px-3.5 py-2.5 text-left text-sm rounded-lg border transition-colors flex items-center justify-between gap-2 ${
                          revealed ? 'cursor-default' : 'cursor-pointer'
                        } ${cls}`}
                      >
                        <span className="flex items-start gap-2">
                          <span className="font-mono text-xs text-[#78716C] mt-0.5">
                            {String.fromCharCode(65 + oIdx)}.
                          </span>
                          <span>{opt}</span>
                        </span>
                        {revealed && optIsRight && (
                          <CheckCircle2 className="w-4 h-4 text-[#047857] shrink-0" aria-hidden="true" />
                        )}
                        {revealed && optIsSelected && !optIsRight && (
                          <XCircle className="w-4 h-4 text-[#B91C1C] shrink-0" aria-hidden="true" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {chosen !== undefined && (
                  <p
                    className={`text-xs font-medium ${
                      isRight ? 'text-[#047857]' : 'text-[#B91C1C]'
                    }`}
                  >
                    {isRight ? 'Chính xác · ' : 'Chưa đúng · '}
                    <span className="text-[#57534E] font-normal">{q.explanation}</span>
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
