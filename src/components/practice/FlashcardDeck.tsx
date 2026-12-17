import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Shuffle,
  Volume2,
} from 'lucide-react';
import type { FlashcardFaceMode, VocabEntry } from '../../types/hanzi';
import { isChineseSpeechSupported, speakChinese } from '../../utils/speech';

interface FlashcardDeckProps {
  lessonNumber: number;
  vocab: VocabEntry[];
  masteredIds: string[];
  onToggleMastered: (vocabId: string, mastered: boolean) => void;
}

export function FlashcardDeck({
  lessonNumber,
  vocab,
  masteredIds,
  onToggleMastered,
}: FlashcardDeckProps) {
  const [faceMode, setFaceMode] = useState<FlashcardFaceMode>('hanzi-first');
  const [onlyUnmastered, setOnlyUnmastered] = useState(false);
  const [shuffledOrder, setShuffledOrder] = useState<string[] | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);

  const speechAvailable = useMemo(() => isChineseSpeechSupported(), []);

  const deck = useMemo(() => {
    let base = [...vocab];
    if (shuffledOrder) {
      const orderMap = new Map(shuffledOrder.map((id, i) => [id, i]));
      base.sort((a, b) => (orderMap.get(a.id) ?? 999) - (orderMap.get(b.id) ?? 999));
    }
    if (onlyUnmastered) {
      const masteredSet = new Set(masteredIds);
      base = base.filter((w) => !masteredSet.has(w.id));
    }
    return base;
  }, [vocab, shuffledOrder, onlyUnmastered, masteredIds]);

  useEffect(() => {
    setCurrentIndex(0);
    setIsFlipped(false);
    setShuffledOrder(null);
    setOnlyUnmastered(false);
  }, [lessonNumber]);

  useEffect(() => {
    if (currentIndex >= deck.length && deck.length > 0) {
      setCurrentIndex(deck.length - 1);
      setIsFlipped(false);
    }
  }, [deck.length, currentIndex]);

  const currentCard = deck[currentIndex] ?? null;
  const isCurrentMastered = currentCard ? masteredIds.includes(currentCard.id) : false;

  const goPrev = useCallback(() => {
    if (deck.length === 0) return;
    setIsFlipped(false);
    setCurrentIndex((prev) => (prev - 1 + deck.length) % deck.length);
  }, [deck.length]);

  const goNext = useCallback(() => {
    if (deck.length === 0) return;
    setIsFlipped(false);
    setCurrentIndex((prev) => (prev + 1) % deck.length);
  }, [deck.length]);

  const handleShuffle = () => {
    const ids = vocab.map((v) => v.id);
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    setShuffledOrder(ids);
    setCurrentIndex(0);
    setIsFlipped(false);
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (event.code === 'Space') {
        event.preventDefault();
        setIsFlipped((f) => !f);
      } else if (event.code === 'ArrowRight') {
        goNext();
      } else if (event.code === 'ArrowLeft') {
        goPrev();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [goNext, goPrev]);

  const masteredCount = useMemo(
    () => vocab.filter((v) => masteredIds.includes(v.id)).length,
    [vocab, masteredIds]
  );

  const renderFront = (card: VocabEntry) => {
    if (faceMode === 'hanzi-first') {
      return (
        <div className="flex flex-col items-center justify-center text-center">
          <span className="text-xs font-medium text-[#78716C] mb-4">Mặt trước · Chữ Hán</span>
          <div className="font-hanzi text-6xl sm:text-7xl font-medium text-[#1C1917] tracking-wide leading-tight">
            {card.hanzi}
          </div>
          <p className="mt-6 text-sm text-[#78716C]">Nhấn vào thẻ hoặc phím Space để lật xem Pinyin và nghĩa</p>
        </div>
      );
    }
    if (faceMode === 'pinyin-first') {
      return (
        <div className="flex flex-col items-center justify-center text-center">
          <span className="text-xs font-medium text-[#78716C] mb-4">Mặt trước · Phiên âm Pinyin</span>
          <div className="text-4xl sm:text-5xl font-semibold text-[#1C1917] tracking-tight">
            {card.pinyin}
          </div>
          <p className="mt-3 text-sm text-[#57534E]">{card.posVi}</p>
          <p className="mt-6 text-sm text-[#78716C]">Nhấn để kiểm tra chữ Hán và nghĩa tiếng Việt</p>
        </div>
      );
    }
    return (
      <div className="flex flex-col items-center justify-center text-center px-4">
        <span className="text-xs font-medium text-[#78716C] mb-4">Mặt trước · Nghĩa tiếng Việt</span>
        <div className="text-2xl sm:text-3xl font-semibold text-[#1C1917] leading-snug max-w-md">
          {card.meaningVi}
        </div>
        <p className="mt-3 text-sm text-[#57534E]">{card.posVi}</p>
        <p className="mt-6 text-sm text-[#78716C]">Nhấn để kiểm tra chữ Hán và Pinyin</p>
      </div>
    );
  };

  const renderBack = (card: VocabEntry) => (
    <div className="flex flex-col items-center justify-center text-center px-4">
      <span className="text-xs font-medium text-[#78716C] mb-3">
        Bài {card.lesson} · {card.posVi}
        {card.posRaw ? ` (${card.posRaw})` : ''}
      </span>
      <div className="font-hanzi text-5xl sm:text-6xl font-medium text-[#1C1917] leading-tight">
        {card.hanzi}
      </div>
      <div className="mt-3 text-2xl font-semibold text-[#B91C1C] tracking-tight">
        {card.pinyin}
      </div>
      <div className="mt-4 pt-4 border-t border-[#E7E5E4] w-full max-w-sm">
        <p className="text-lg font-medium text-[#1C1917]">{card.meaningVi}</p>
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-[#E7E5E4]">
        <div className="flex items-center gap-1 p-1 bg-[#F5F5F4] rounded-lg" role="tablist" aria-label="Chế độ hiển thị mặt thẻ">
          {(
            [
              { id: 'hanzi-first', label: 'Hán tự trước' },
              { id: 'pinyin-first', label: 'Pinyin trước' },
              { id: 'meaning-first', label: 'Nghĩa Việt trước' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setFaceMode(item.id);
                setIsFlipped(false);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                faceMode === item.id
                  ? 'bg-white text-[#1C1917] shadow-xs'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setOnlyUnmastered((v) => !v);
              setCurrentIndex(0);
              setIsFlipped(false);
            }}
            className={`px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              onlyUnmastered
                ? 'bg-[#1C1917] text-white border-[#1C1917]'
                : 'bg-white text-[#44403C] border-[#D6D3D1] hover:border-[#A8A29E]'
            }`}
          >
            {onlyUnmastered ? 'Đang lọc: Chưa nhớ' : 'Chỉ xem thẻ chưa nhớ'}
          </button>
          <button
            type="button"
            onClick={handleShuffle}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#D6D3D1] bg-white text-[#44403C] hover:border-[#A8A29E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Shuffle className="w-3.5 h-3.5" aria-hidden="true" />
            Trộn thẻ
          </button>
        </div>
      </div>

      {/* Status text (zero pills) */}
      <div className="flex items-center justify-between text-sm text-[#57534E] tabular-nums">
        <div>
          Thẻ{' '}
          <span className="font-semibold text-[#1C1917]">
            {deck.length === 0 ? 0 : currentIndex + 1}
          </span>{' '}
          / {deck.length}
        </div>
        <div>
          Đã thuộc trong phiên:{' '}
          <span className="font-semibold text-[#047857]">
            {masteredCount} / {vocab.length}
          </span>
        </div>
      </div>

      {/* Card Stage */}
      {currentCard ? (
        <div className="max-w-2xl mx-auto">
          <div
            role="button"
            tabIndex={0}
            aria-label={isFlipped ? 'Lật lại mặt trước flashcard' : 'Lật xem đáp án flashcard'}
            onClick={() => setIsFlipped((f) => !f)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                setIsFlipped((f) => !f);
              }
            }}
            className="perspective-1000 w-full h-[320px] sm:h-[350px] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#B91C1C] rounded-xl"
          >
            <div
              className={`relative w-full h-full preserve-3d flashcard-transition transition-transform duration-300 ${
                isFlipped ? 'rotate-y-180' : ''
              }`}
            >
              {/* Front Face */}
              <div className="absolute inset-0 backface-hidden bg-white border border-[#E7E5E4] rounded-xl p-8 flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-[#78716C] tabular-nums">
                    Nhóm {currentCard.group} · Bài {currentCard.lesson}
                  </span>
                  {speechAvailable && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        speakChinese(currentCard.hanzi);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#44403C] hover:text-[#1C1917] bg-[#F5F5F4] hover:bg-[#E7E5E4] rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Nghe phát âm
                    </button>
                  )}
                </div>

                <div className="my-auto">{renderFront(currentCard)}</div>

                <div className="flex items-center justify-between text-xs text-[#78716C]">
                  <span>{isCurrentMastered ? 'Trạng thái: Đã nhớ' : 'Trạng thái: Đang ôn'}</span>
                  <span>Phím ← / → để chuyển thẻ</span>
                </div>
              </div>

              {/* Back Face */}
              <div className="absolute inset-0 backface-hidden rotate-y-180 bg-[#FEF2F2]/35 border border-[#FECACA] rounded-xl p-8 flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#991B1B]">Mặt sau · Đáp án đầy đủ</span>
                  {speechAvailable && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        speakChinese(currentCard.hanzi);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#991B1B] bg-white border border-[#FECACA] hover:bg-[#FEF2F2] rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Phát âm
                    </button>
                  )}
                </div>

                <div className="my-auto">{renderBack(currentCard)}</div>

                <div className="text-center text-xs text-[#78716C]">
                  Nhấn vào thẻ để quay lại mặt trước
                </div>
              </div>
            </div>
          </div>

          {/* Controls below card */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={goPrev}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-[#1C1917] bg-white border border-[#D6D3D1] rounded-lg hover:bg-[#F5F5F4] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                Thẻ trước
              </button>
              <button
                type="button"
                onClick={goNext}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-[#1C1917] bg-white border border-[#D6D3D1] rounded-lg hover:bg-[#F5F5F4] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Thẻ tiếp
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onToggleMastered(currentCard.id, false);
                  goNext();
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-[#57534E] bg-white border border-[#D6D3D1] rounded-lg hover:bg-[#F5F5F4] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                Chưa nhớ
              </button>
              <button
                type="button"
                onClick={() => {
                  onToggleMastered(currentCard.id, true);
                  if (!onlyUnmastered) {
                    goNext();
                  } else {
                    setIsFlipped(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-white bg-[#047857] hover:bg-[#065F46] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Check className="w-4 h-4" aria-hidden="true" />
                Đã nhớ
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-[#E7E5E4] rounded-xl p-10 text-center max-w-xl mx-auto">
          <p className="text-lg font-semibold text-[#1C1917]">
            Bạn đã đánh dấu thuộc toàn bộ từ vựng của bài này trong phiên hiện tại.
          </p>
          <p className="mt-2 text-sm text-[#57534E]">
            Tắt bộ lọc để xem lại tất cả {vocab.length} thẻ từ vựng.
          </p>
          <button
            type="button"
            onClick={() => setOnlyUnmastered(false)}
            className="mt-5 px-4 py-2.5 text-sm font-medium text-white bg-[#B91C1C] hover:bg-[#991B1B] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            Xem lại toàn bộ bộ thẻ
          </button>
        </div>
      )}
    </div>
  );
}
