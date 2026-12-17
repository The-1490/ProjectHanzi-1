import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, RotateCcw, Shuffle, Volume2, XCircle } from 'lucide-react';
import type { MatchingPair, MatchingSet, VocabEntry } from '../../types/hanzi';
import { isChineseSpeechSupported, speakChinese } from '../../utils/speech';

interface WordMatchingModuleProps {
  lessonNumber: number;
  matchingSets: MatchingSet[];
  lessonVocab: VocabEntry[];
  onComplete?: (correct: number, total: number) => void;
}

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function WordMatchingModule({
  lessonNumber,
  matchingSets,
  lessonVocab,
  onComplete,
}: WordMatchingModuleProps) {
  const [targetType, setTargetType] = useState<'meaning' | 'pinyin'>('meaning');
  const [activeSetIndex, setActiveSetIndex] = useState(0);
  const [customPairs, setCustomPairs] = useState<MatchingPair[] | null>(null);

  const [leftOrder, setLeftOrder] = useState<MatchingPair[]>([]);
  const [rightOrder, setRightOrder] = useState<MatchingPair[]>([]);
  const [selectedLeft, setSelectedLeft] = useState<string | null>(null);
  const [selectedRight, setSelectedRight] = useState<string | null>(null);
  const [matchedIds, setMatchedIds] = useState<string[]>([]);
  const [wrongPair, setWrongPair] = useState<{ left: string; right: string } | null>(null);
  const [attempts, setAttempts] = useState(0);

  const speechAvailable = useMemo(() => isChineseSpeechSupported(), []);

  const currentPairs = useMemo(() => {
    if (customPairs) return customPairs;
    return matchingSets[activeSetIndex]?.pairs ?? [];
  }, [customPairs, matchingSets, activeSetIndex]);

  const initRound = (pairs: MatchingPair[]) => {
    setLeftOrder(shuffleArray(pairs));
    setRightOrder(shuffleArray(pairs));
    setSelectedLeft(null);
    setSelectedRight(null);
    setMatchedIds([]);
    setWrongPair(null);
    setAttempts(0);
  };

  useEffect(() => {
    setActiveSetIndex(0);
    setCustomPairs(null);
  }, [lessonNumber]);

  useEffect(() => {
    initRound(currentPairs);
  }, [currentPairs]);

  const evaluatePair = (leftId: string, rightId: string) => {
    setAttempts((a) => a + 1);
    if (leftId === rightId) {
      const nextMatched = [...matchedIds, leftId];
      setMatchedIds(nextMatched);
      setSelectedLeft(null);
      setSelectedRight(null);
      setWrongPair(null);
      if (nextMatched.length === currentPairs.length && currentPairs.length > 0) {
        onComplete?.(currentPairs.length, Math.max(attempts + 1, currentPairs.length));
      }
    } else {
      setWrongPair({ left: leftId, right: rightId });
      setTimeout(() => {
        setWrongPair(null);
        setSelectedLeft(null);
        setSelectedRight(null);
      }, 650);
    }
  };

  const handleLeftClick = (id: string) => {
    if (matchedIds.includes(id) || wrongPair) return;
    if (selectedRight) {
      evaluatePair(id, selectedRight);
    } else {
      setSelectedLeft((prev) => (prev === id ? null : id));
    }
  };

  const handleRightClick = (id: string) => {
    if (matchedIds.includes(id) || wrongPair) return;
    if (selectedLeft) {
      evaluatePair(selectedLeft, id);
    } else {
      setSelectedRight((prev) => (prev === id ? null : id));
    }
  };

  const createRandomRound = () => {
    const picked = shuffleArray(lessonVocab)
      .slice(0, Math.min(5, lessonVocab.length))
      .map((w) => ({
        id: w.id,
        hanzi: w.hanzi,
        pinyin: w.pinyin,
        meaningVi: w.meaningVi,
      }));
    setCustomPairs(picked);
  };

  const isRoundComplete =
    currentPairs.length > 0 && matchedIds.length === currentPairs.length;

  return (
    <div className="space-y-6">
      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-[#E7E5E4]">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-[#F5F5F4] rounded-lg">
            {matchingSets.map((set, idx) => (
              <button
                key={set.id}
                type="button"
                onClick={() => {
                  setCustomPairs(null);
                  setActiveSetIndex(idx);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  !customPairs && activeSetIndex === idx
                    ? 'bg-white text-[#1C1917] shadow-xs'
                    : 'text-[#57534E] hover:text-[#1C1917]'
                }`}
              >
                Lượt {idx + 1}
              </button>
            ))}
            <button
              type="button"
              onClick={createRandomRound}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                customPairs
                  ? 'bg-white text-[#1C1917] shadow-xs'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              <Shuffle className="w-3.5 h-3.5" aria-hidden="true" />
              Ngẫu nhiên
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#F5F5F4] rounded-lg">
          <button
            type="button"
            onClick={() => setTargetType('meaning')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              targetType === 'meaning'
                ? 'bg-white text-[#1C1917] shadow-xs'
                : 'text-[#57534E] hover:text-[#1C1917]'
            }`}
          >
            Hán tự ↔ Nghĩa Việt
          </button>
          <button
            type="button"
            onClick={() => setTargetType('pinyin')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              targetType === 'pinyin'
                ? 'bg-white text-[#1C1917] shadow-xs'
                : 'text-[#57534E] hover:text-[#1C1917]'
            }`}
          >
            Hán tự ↔ Pinyin
          </button>
        </div>
      </div>

      {/* Round summary line */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-[#57534E] tabular-nums">
        <span>
          {customPairs
            ? 'Lượt nối từ ngẫu nhiên từ bảng từ vựng bài học'
            : matchingSets[activeSetIndex]?.title}
        </span>
        <span>
          Đã nối <strong className="text-[#047857]">{matchedIds.length}</strong> /{' '}
          {currentPairs.length} cặp · Số lần thử: <strong className="text-[#1C1917]">{attempts}</strong>
        </span>
      </div>

      {/* Feedback Banner (dual-coded) */}
      {wrongPair && (
        <div
          role="status"
          className="flex items-center gap-2 px-4 py-2.5 bg-[#FEF2F2] border border-[#FECACA] rounded-lg text-sm text-[#991B1B]"
        >
          <XCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Chưa khớp — hãy chọn lại cặp Hán tự tương ứng.</span>
        </div>
      )}

      {isRoundComplete && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 bg-[#ECFDF5] border border-[#A7F3D0] rounded-xl text-sm text-[#065F46]"
        >
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span className="font-medium">
              Hoàn thành lượt nối từ ({currentPairs.length}/{currentPairs.length} cặp sau {attempts} lần thử).
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => initRound(currentPairs)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#065F46] bg-white border border-[#A7F3D0] hover:bg-[#D1FAE5] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Chơi lại lượt này
            </button>
            <button
              type="button"
              onClick={createRandomRound}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#047857] hover:bg-[#065F46] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Shuffle className="w-3.5 h-3.5" aria-hidden="true" />
              Lượt mới ngẫu nhiên
            </button>
          </div>
        </div>
      )}

      {/* Two-Column Matching Board */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-3xl mx-auto">
        <div className="space-y-3">
          <p className="text-xs font-medium text-[#78716C] px-1">Cột A · Chữ Hán</p>
          {leftOrder.map((pair) => {
            const isMatched = matchedIds.includes(pair.id);
            const isSelected = selectedLeft === pair.id;
            const isWrong = wrongPair?.left === pair.id;

            let cls =
              'border-[#D6D3D1] bg-white text-[#1C1917] hover:border-[#1C1917] hover:bg-[#FAFAF9]';
            if (isMatched) {
              cls = 'border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]';
            } else if (isWrong) {
              cls = 'border-[#B91C1C] bg-[#FEF2F2] text-[#991B1B]';
            } else if (isSelected) {
              cls = 'border-[#B91C1C] bg-[#FEF2F2]/60 text-[#1C1917] ring-2 ring-[#B91C1C]/20';
            }

            return (
              <div
                key={`left-${pair.id}`}
                className={`min-h-[64px] px-4 py-3 rounded-xl border transition-colors flex items-center justify-between gap-3 ${cls}`}
              >
                <button
                  type="button"
                  disabled={isMatched}
                  onClick={() => handleLeftClick(pair.id)}
                  className={`flex-1 text-left flex items-center gap-3 ${
                    isMatched ? 'cursor-default' : 'cursor-pointer'
                  }`}
                >
                  <span className="font-hanzi text-2xl sm:text-3xl font-medium">
                    {pair.hanzi}
                  </span>
                  {isMatched && (
                    <span className="text-xs font-medium text-[#047857]">{pair.pinyin}</span>
                  )}
                </button>
                <div className="flex items-center gap-2 shrink-0">
                  {speechAvailable && (
                    <button
                      type="button"
                      aria-label={`Nghe phát âm ${pair.hanzi}`}
                      onClick={() => speakChinese(pair.hanzi)}
                      className="p-2 text-[#57534E] hover:text-[#1C1917] hover:bg-black/5 rounded-md transition-colors cursor-pointer"
                    >
                      <Volume2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}
                  {isMatched && (
                    <CheckCircle2 className="w-4 h-4 text-[#047857]" aria-hidden="true" />
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="space-y-3">
          <p className="text-xs font-medium text-[#78716C] px-1">
            Cột B · {targetType === 'meaning' ? 'Nghĩa tiếng Việt' : 'Phiên âm Pinyin'}
          </p>
          {rightOrder.map((pair) => {
            const isMatched = matchedIds.includes(pair.id);
            const isSelected = selectedRight === pair.id;
            const isWrong = wrongPair?.right === pair.id;

            let cls =
              'border-[#D6D3D1] bg-white text-[#1C1917] hover:border-[#1C1917] hover:bg-[#FAFAF9]';
            if (isMatched) {
              cls = 'border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]';
            } else if (isWrong) {
              cls = 'border-[#B91C1C] bg-[#FEF2F2] text-[#991B1B]';
            } else if (isSelected) {
              cls = 'border-[#B91C1C] bg-[#FEF2F2]/60 text-[#1C1917] ring-2 ring-[#B91C1C]/20';
            }

            return (
              <button
                key={`right-${pair.id}`}
                type="button"
                disabled={isMatched}
                onClick={() => handleRightClick(pair.id)}
                className={`w-full min-h-[64px] px-4 py-3 rounded-xl border transition-colors flex items-center justify-between gap-3 text-left ${
                  isMatched ? 'cursor-default' : 'cursor-pointer'
                } ${cls}`}
              >
                <span className={targetType === 'pinyin' ? 'text-lg font-semibold' : 'text-base font-medium'}>
                  {targetType === 'meaning' ? pair.meaningVi : pair.pinyin}
                </span>
                {isMatched && (
                  <CheckCircle2 className="w-4 h-4 text-[#047857] shrink-0" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
