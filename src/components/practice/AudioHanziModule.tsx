import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, RotateCcw, Shuffle, Volume2, XCircle } from 'lucide-react';
import type { AnswerOrderMode, VocabEntry } from '../../types/hanzi';
import { orderOptions } from '../../utils/optionsOrder';
import { speakChinese } from '../../utils/speech';

interface AudioHanziModuleProps {
  lessonNumber: number;
  lessonVocab: VocabEntry[];
  answerOrderMode: AnswerOrderMode;
  onChangeAnswerOrderMode: (mode: AnswerOrderMode) => void;
  onComplete?: (correct: number, total: number) => void;
}

type DrillType = 'listen-pick-hanzi' | 'hanzi-pick-pinyin';

interface AudioHanziQuestion {
  id: string;
  target: VocabEntry;
  options: VocabEntry[];
}

function buildQuestions(
  lessonVocab: VocabEntry[],
  mode: AnswerOrderMode,
  count = 10
): AudioHanziQuestion[] {
  const shuffled = [...lessonVocab].sort(() => Math.random() - 0.5);
  const picked = shuffled.slice(0, Math.min(count, shuffled.length));

  return picked.map((target, idx) => {
    const distractors = lessonVocab
      .filter((w) => w.id !== target.id && w.pinyin !== target.pinyin)
      .sort(() => Math.random() - 0.5)
      .slice(0, 3);
    const ordered = orderOptions([target, ...distractors], (w) => w.id === target.id, mode);
    return {
      id: `ah-${target.id}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      target,
      options: ordered,
    };
  });
}

export function AudioHanziModule({
  lessonNumber,
  lessonVocab,
  answerOrderMode,
  onChangeAnswerOrderMode,
  onComplete,
}: AudioHanziModuleProps) {
  const [drillType, setDrillType] = useState<DrillType>('listen-pick-hanzi');
  const [slowRate, setSlowRate] = useState(false);
  const [questions, setQuestions] = useState<AudioHanziQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [results, setResults] = useState<Record<string, boolean>>({});
  const [finished, setFinished] = useState(false);

  const regenerate = useCallback(
    (orderMode: AnswerOrderMode) => {
      setQuestions(buildQuestions(lessonVocab, orderMode, Math.min(10, lessonVocab.length)));
      setCurrentIdx(0);
      setSelectedId(null);
      setResults({});
      setFinished(false);
    },
    [lessonVocab]
  );

  useEffect(() => {
    regenerate(answerOrderMode);
  }, [lessonNumber, answerOrderMode, regenerate]);

  const currentQ = questions[currentIdx];

  const correctCount = useMemo(
    () => Object.values(results).filter(Boolean).length,
    [results]
  );

  const handlePlay = () => {
    if (!currentQ) return;
    speakChinese(currentQ.target.hanzi, { rate: slowRate ? 0.78 : 1 });
  };

  const handleSelect = (option: VocabEntry) => {
    if (selectedId !== null || !currentQ) return;
    setSelectedId(option.id);
    setResults((prev) => ({ ...prev, [currentQ.id]: option.id === currentQ.target.id }));
    if (drillType === 'hanzi-pick-pinyin') {
      speakChinese(currentQ.target.hanzi, { rate: slowRate ? 0.78 : 1 });
    }
  };

  const handleNext = () => {
    if (currentIdx + 1 >= questions.length) {
      const totalRight = Object.values(results).filter(Boolean).length;
      setFinished(true);
      onComplete?.(totalRight, questions.length);
    } else {
      const nextIdx = currentIdx + 1;
      setCurrentIdx(nextIdx);
      setSelectedId(null);
      if (drillType === 'listen-pick-hanzi' && questions[nextIdx]) {
        speakChinese(questions[nextIdx].target.hanzi, { rate: slowRate ? 0.78 : 1 });
      }
    }
  };

  const cleanHanzi = (h: string) => h.replace(/（.*?）/g, '').trim();

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-[#E7E5E4]">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-[#F5F5F4] rounded-lg">
            <button
              type="button"
              onClick={() => {
                setDrillType('listen-pick-hanzi');
                regenerate(answerOrderMode);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                drillType === 'listen-pick-hanzi'
                  ? 'bg-white text-[#1C1917] shadow-xs'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              Nghe phát âm → Chọn Hán tự
            </button>
            <button
              type="button"
              onClick={() => {
                setDrillType('hanzi-pick-pinyin');
                regenerate(answerOrderMode);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                drillType === 'hanzi-pick-pinyin'
                  ? 'bg-white text-[#1C1917] shadow-xs'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              Nhìn Hán tự → Chọn Pinyin
            </button>
          </div>

          <button
            type="button"
            onClick={() => setSlowRate((v) => !v)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              slowRate
                ? 'bg-[#1C1917] text-white border-[#1C1917]'
                : 'bg-white text-[#44403C] border-[#D6D3D1] hover:border-[#A8A29E]'
            }`}
          >
            Tốc độ: {slowRate ? 'Chậm (0.78x)' : 'Chuẩn (1.0x)'}
          </button>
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
          <span className="text-sm text-[#57534E] tabular-nums">
            Câu <strong className="text-[#1C1917]">{Math.min(currentIdx + 1, questions.length)}</strong>/{questions.length}
          </span>
        </div>
      </div>

      {/* Progress */}
      <div className="w-full h-1.5 bg-[#E7E5E4] rounded-full overflow-hidden">
        <div
          className="h-full bg-[#B91C1C] transition-all duration-200"
          style={{
            width: `${
              questions.length === 0
                ? 0
                : finished
                  ? 100
                  : ((currentIdx + (selectedId ? 1 : 0)) / questions.length) * 100
            }%`,
          }}
        />
      </div>

      {finished ? (
        <div className="bg-white border border-[#E7E5E4] rounded-xl p-8 max-w-2xl mx-auto text-center">
          <p className="text-xs font-medium text-[#78716C]">Kết quả Chọn Hán tự – Phát âm</p>
          <p className="mt-2 text-4xl font-bold text-[#1C1917] tabular-nums">
            {correctCount} / {questions.length}
          </p>
          <p className="mt-1 text-sm text-[#57534E] tabular-nums">
            Độ chính xác: {Math.round((correctCount / Math.max(1, questions.length)) * 100)}%
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <button
              type="button"
              onClick={() => regenerate(answerOrderMode)}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#B91C1C] hover:bg-[#991B1B] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Shuffle className="w-4 h-4" aria-hidden="true" />
              Luyện lượt mới
            </button>
          </div>
        </div>
      ) : currentQ ? (
        <div className="bg-white border border-[#E7E5E4] rounded-xl p-6 sm:p-8 max-w-2xl mx-auto">
          {drillType === 'listen-pick-hanzi' ? (
            <div className="text-center py-4">
              <p className="text-xs font-medium text-[#78716C]">
                Nhấn nút nghe để phát âm tiếng Trung, sau đó chọn chữ Hán đúng
              </p>
              <div className="mt-5 flex flex-col items-center gap-3">
                <button
                  type="button"
                  onClick={handlePlay}
                  className="inline-flex items-center gap-2.5 px-6 py-4 text-base font-semibold text-white bg-[#B91C1C] hover:bg-[#991B1B] rounded-xl transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Volume2 className="w-5 h-5" aria-hidden="true" />
                  Nghe phát âm từ vựng
                </button>
                <span className="text-xs text-[#78716C]">
                  Gợi ý nghĩa: {selectedId !== null ? currentQ.target.meaningVi : 'Sẽ hiển thị sau khi chọn'}
                </span>
              </div>
            </div>
          ) : (
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-[#78716C]">
                  Chọn phiên âm Pinyin và thanh điệu chính xác cho chữ Hán
                </p>
                <div className="mt-3 font-hanzi text-5xl sm:text-6xl font-medium text-[#1C1917]">
                  {cleanHanzi(currentQ.target.hanzi)}
                </div>
              </div>
              <button
                type="button"
                onClick={handlePlay}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#44403C] bg-[#F5F5F4] hover:bg-[#E7E5E4] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Volume2 className="w-4 h-4" aria-hidden="true" />
                Nghe phát âm
              </button>
            </div>
          )}

          {/* 4 Options */}
          <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-3">
            {currentQ.options.map((opt, idx) => {
              const revealed = selectedId !== null;
              const isSelected = selectedId === opt.id;
              const isRight = opt.id === currentQ.target.id;

              let cls =
                'border-[#D6D3D1] bg-white text-[#1C1917] hover:border-[#1C1917] hover:bg-[#FAFAF9]';
              if (revealed) {
                if (isRight) cls = 'border-[#047857] bg-[#ECFDF5] text-[#065F46]';
                else if (isSelected) cls = 'border-[#B91C1C] bg-[#FEF2F2] text-[#991B1B]';
                else cls = 'border-[#E7E5E4] bg-[#FAFAF9] text-[#A8A29E]';
              }

              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={revealed}
                  onClick={() => handleSelect(opt)}
                  className={`min-h-[64px] px-4 py-3 text-left rounded-lg border transition-colors flex items-center justify-between gap-3 ${
                    revealed ? 'cursor-default' : 'cursor-pointer'
                  } ${cls}`}
                >
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-mono text-[#78716C] tabular-nums">
                      {String.fromCharCode(65 + idx)}.
                    </span>
                    {drillType === 'listen-pick-hanzi' ? (
                      <span className="font-hanzi text-2xl sm:text-3xl font-medium">
                        {cleanHanzi(opt.hanzi)}
                      </span>
                    ) : (
                      <span className="text-lg font-semibold">{opt.pinyin}</span>
                    )}
                  </div>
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

          {/* Feedback */}
          {selectedId !== null && (
            <div className="mt-6 pt-5 border-t border-[#E7E5E4] flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-start gap-2.5">
                {selectedId === currentQ.target.id ? (
                  <CheckCircle2 className="w-5 h-5 text-[#047857] shrink-0 mt-0.5" aria-hidden="true" />
                ) : (
                  <XCircle className="w-5 h-5 text-[#B91C1C] shrink-0 mt-0.5" aria-hidden="true" />
                )}
                <div className="text-sm">
                  <p
                    className={`font-semibold ${
                      selectedId === currentQ.target.id ? 'text-[#047857]' : 'text-[#B91C1C]'
                    }`}
                  >
                    {selectedId === currentQ.target.id ? 'Chính xác' : 'Chưa đúng'}
                  </p>
                  <p className="mt-0.5 text-[#57534E]">
                    <span className="font-hanzi text-base text-[#1C1917] mr-1.5">
                      {cleanHanzi(currentQ.target.hanzi)}
                    </span>
                    <span className="text-[#B91C1C] font-medium mr-1.5">
                      {currentQ.target.pinyin}
                    </span>
                    · {currentQ.target.meaningVi}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePlay}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium text-[#44403C] bg-[#F5F5F4] hover:bg-[#E7E5E4] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  Nghe lại
                </button>
                <button
                  type="button"
                  onClick={handleNext}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-medium text-white bg-[#1C1917] hover:bg-[#292524] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  {currentIdx + 1 >= questions.length ? 'Xem kết quả' : 'Câu tiếp theo'}
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
