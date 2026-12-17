import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eraser,
  Eye,
  EyeOff,
  HelpCircle,
  Mic,
  MicOff,
  PenTool,
  RotateCcw,
  Volume2,
  XCircle,
} from 'lucide-react';
import type { SpeakingSentence, VocabEntry } from '../../types/hanzi';
import { normalizeAnswerInput, speakChinese } from '../../utils/speech';

interface SpeakingWritingModuleProps {
  lessonNumber: number;
  speakingSentences: SpeakingSentence[];
  lessonVocab: VocabEntry[];
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function extractHanziChars(text: string): string[] {
  return [...text].filter((ch) => /[\u4e00-\u9fff]/.test(ch));
}

function evaluateSpokenSentence(targetText: string, spokenText: string) {
  const targetChars = extractHanziChars(targetText);
  const spokenChars = extractHanziChars(spokenText);

  // Greedy order-preserving LCS matching so missing/extra characters still score fairly
  const matched = new Array<boolean>(targetChars.length).fill(false);
  let searchFrom = 0;
  for (let i = 0; i < targetChars.length; i++) {
    const foundAt = spokenChars.indexOf(targetChars[i], searchFrom);
    if (foundAt !== -1) {
      matched[i] = true;
      searchFrom = foundAt + 1;
    } else if (spokenChars.includes(targetChars[i])) {
      matched[i] = true;
    }
  }

  const hits = matched.filter(Boolean).length;
  const score = targetChars.length === 0 ? 0 : Math.round((hits / targetChars.length) * 100);
  return { targetChars, matched, score, hits };
}

/* Interactive Tian Zi Ge (田字格) Chinese Writing Canvas */
function HanziPracticeCanvas({ guideText }: { guideText: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);
  const [showGuide, setShowGuide] = useState(true);
  const [hasStrokes, setHasStrokes] = useState(false);

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasStrokes(false);
  };

  useEffect(() => {
    clearCanvas();
  }, [guideText]);

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pt = getPoint(e);
    isDrawingRef.current = true;
    ctx.strokeStyle = '#1C1917';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    setHasStrokes(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const pt = getPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    isDrawingRef.current = false;
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-[#57534E]">
          Bảng tập viết tay ô chữ điền (田字格)
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowGuide((v) => !v)}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#44403C] bg-[#F5F5F4] hover:bg-[#E7E5E4] rounded-md transition-colors cursor-pointer whitespace-nowrap"
          >
            {showGuide ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            {showGuide ? 'Ẩn nét mờ' : 'Hiện nét mờ'}
          </button>
          <button
            type="button"
            onClick={clearCanvas}
            disabled={!hasStrokes}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#44403C] bg-[#F5F5F4] hover:bg-[#E7E5E4] disabled:opacity-40 rounded-md transition-colors cursor-pointer whitespace-nowrap"
          >
            <Eraser className="w-3.5 h-3.5" />
            Xóa bảng
          </button>
        </div>
      </div>

      <div className="relative w-full h-[220px] bg-[#FAFAF9] border border-[#D6D3D1] rounded-xl overflow-hidden select-none touch-none">
        {/* Tian Zi Ge SVG guide lines */}
        <svg
          className="absolute inset-0 w-full h-full pointer-events-none"
          viewBox="0 0 400 220"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <line x1="0" y1="110" x2="400" y2="110" stroke="#E7E5E4" strokeDasharray="6 6" />
          <line x1="200" y1="0" x2="200" y2="220" stroke="#E7E5E4" strokeDasharray="6 6" />
        </svg>

        {showGuide && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <span className="font-hanzi text-7xl sm:text-8xl text-[#1C1917]/12 tracking-widest">
              {guideText}
            </span>
          </div>
        )}

        <canvas
          ref={canvasRef}
          width={600}
          height={330}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="relative z-10 w-full h-full cursor-crosshair"
        />
      </div>
    </div>
  );
}

export function SpeakingWritingModule({
  lessonNumber,
  speakingSentences,
  lessonVocab,
}: SpeakingWritingModuleProps) {
  const [subTab, setSubTab] = useState<'speaking' | 'writing'>('speaking');

  // Speaking state
  const [spIdx, setSpIdx] = useState(0);
  const [showSpPinyin, setShowSpPinyin] = useState(true);
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [micError, setMicError] = useState<string | null>(null);
  const [selfChecked, setSelfChecked] = useState<Record<string, boolean>>({});
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  // Writing keyword state
  const [kwIdx, setKwIdx] = useState(0);
  const [typedKeyword, setTypedKeyword] = useState('');
  const [kwResult, setKwResult] = useState<'idle' | 'correct' | 'wrong'>('idle');
  const [showKwHint, setShowKwHint] = useState(false);
  const [kwCorrectCount, setKwCorrectCount] = useState(0);

  const speechRecSupported = useMemo(() => getSpeechRecognitionCtor() !== null, []);

  useEffect(() => {
    setSpIdx(0);
    setTranscript('');
    setMicError(null);
    setIsListening(false);
    setSelfChecked({});
    setKwIdx(0);
    setTypedKeyword('');
    setKwResult('idle');
    setShowKwHint(false);
    setKwCorrectCount(0);
    return () => {
      recognitionRef.current?.stop();
    };
  }, [lessonNumber]);

  const currentSentence = speakingSentences[spIdx];
  const fullTargetSentence = useMemo(() => {
    if (!currentSentence) return '';
    return currentSentence.segments.map((s) => s.hanzi).join('');
  }, [currentSentence]);

  const evaluation = useMemo(() => {
    if (!transcript || !fullTargetSentence) return null;
    return evaluateSpokenSentence(fullTargetSentence, transcript);
  }, [fullTargetSentence, transcript]);

  const startSpeakingTest = () => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setMicError(
        'Trình duyệt này chưa hỗ trợ nhận diện giọng nói tự động. Bạn hãy dùng nút "Nghe mẫu" và luyện đọc theo (Chrome / Edge hỗ trợ chấm điểm tự động).'
      );
      return;
    }

    setMicError(null);
    setTranscript('');

    try {
      recognitionRef.current?.stop();
      const rec = new Ctor();
      rec.lang = 'zh-CN';
      rec.continuous = false;
      rec.interimResults = true;

      rec.onresult = (event) => {
        let combined = '';
        for (let i = 0; i < event.results.length; i++) {
          combined += event.results[i][0]?.transcript ?? '';
        }
        setTranscript(combined);
      };

      rec.onerror = (event) => {
        setIsListening(false);
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setMicError(
            'Trình duyệt chưa cấp quyền micro (hoặc khung xem trước chặn micro). Hãy cho phép quyền micro trên thanh địa chỉ hoặc mở bản website GitHub để thu âm.'
          );
        } else if (event.error === 'no-speech') {
          setMicError('Chưa nghe thấy giọng nói. Hãy nhấn lại và đọc to, rõ cả câu tiếng Trung.');
        } else {
          setMicError(`Không thể nhận diện giọng nói (${event.error}). Hãy thử lại.`);
        }
      };

      rec.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = rec;
      setIsListening(true);
      rec.start();
    } catch {
      setIsListening(false);
      setMicError('Không thể khởi động micro. Vui lòng kiểm tra quyền truy cập micro của trình duyệt.');
    }
  };

  const stopSpeakingTest = () => {
    recognitionRef.current?.stop();
    setIsListening(false);
  };

  const currentKeyword = lessonVocab[kwIdx];
  const cleanKwHanzi = currentKeyword
    ? currentKeyword.hanzi.replace(/（.*?）/g, '').trim()
    : '';

  const handleCheckKeyword = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentKeyword || !typedKeyword.trim()) return;
    const raw = typedKeyword.trim();
    const norm = normalizeAnswerInput(raw);
    const normPinyin = normalizeAnswerInput(currentKeyword.pinyin);
    const isExactHanzi = raw === cleanKwHanzi || raw === currentKeyword.hanzi;
    const isPinyinMatch =
      norm === normPinyin || norm === normPinyin.replace(/\s+/g, '');

    if (isExactHanzi || isPinyinMatch) {
      if (kwResult !== 'correct') {
        setKwCorrectCount((c) => c + 1);
      }
      setKwResult('correct');
      speakChinese(cleanKwHanzi);
    } else {
      setKwResult('wrong');
    }
  };

  const moveKeyword = (delta: number) => {
    if (lessonVocab.length === 0) return;
    setKwIdx((prev) => (prev + delta + lessonVocab.length) % lessonVocab.length);
    setTypedKeyword('');
    setKwResult('idle');
    setShowKwHint(false);
  };

  return (
    <div className="space-y-6">
      {/* Sub-mode switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-[#E7E5E4]">
        <div className="flex items-center gap-1 p-1 bg-[#F5F5F4] rounded-lg">
          <button
            type="button"
            onClick={() => setSubTab('speaking')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === 'speaking'
                ? 'bg-white text-[#1C1917] shadow-xs'
                : 'text-[#57534E] hover:text-[#1C1917]'
            }`}
          >
            <Mic className="w-3.5 h-3.5" aria-hidden="true" />
            Test phát âm (Nói cả câu)
          </button>
          <button
            type="button"
            onClick={() => setSubTab('writing')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === 'writing'
                ? 'bg-white text-[#1C1917] shadow-xs'
                : 'text-[#57534E] hover:text-[#1C1917]'
            }`}
          >
            <PenTool className="w-3.5 h-3.5" aria-hidden="true" />
            Viết từ khóa &amp; Tập viết Hán tự
          </button>
        </div>

        {subTab === 'speaking' ? (
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setShowSpPinyin((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#D6D3D1] bg-white text-[#44403C] hover:border-[#A8A29E] transition-colors cursor-pointer whitespace-nowrap"
            >
              {showSpPinyin ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              {showSpPinyin ? 'Ẩn Pinyin' : 'Hiện Pinyin'}
            </button>
            <span className="text-sm text-[#57534E] tabular-nums">
              Câu <strong className="text-[#1C1917]">{spIdx + 1}</strong>/{speakingSentences.length}
            </span>
          </div>
        ) : (
          <span className="text-sm text-[#57534E] tabular-nums">
            Từ khóa <strong className="text-[#1C1917]">{kwIdx + 1}</strong>/{lessonVocab.length} · Đạt{' '}
            <strong className="text-[#047857]">{kwCorrectCount}</strong>
          </span>
        )}
      </div>

      {/* TAB 1: SPEAKING FULL SENTENCE TEST */}
      {subTab === 'speaking' && currentSentence && (
        <div className="bg-white border border-[#E7E5E4] rounded-xl p-6 sm:p-8 max-w-3xl mx-auto space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-[#78716C]">
                Đọc to trọn vẹn câu tiếng Trung sau vào micro
              </p>
              <p className="mt-1 text-base font-medium text-[#1C1917]">
                {currentSentence.translationVi}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => speakChinese(fullTargetSentence, { rate: 0.78 })}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#44403C] bg-[#F5F5F4] hover:bg-[#E7E5E4] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                Nghe chậm
              </button>
              <button
                type="button"
                onClick={() => speakChinese(fullTargetSentence, { rate: 1 })}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#1C1917] bg-white border border-[#D6D3D1] hover:bg-[#F5F5F4] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                Nghe mẫu chuẩn
              </button>
            </div>
          </div>

          {/* Ruby Pinyin sentence display */}
          <div className="py-7 px-5 bg-[#FAFAF9] border border-[#E7E5E4] rounded-xl flex flex-wrap items-end justify-center gap-x-2 gap-y-5 leading-none">
            {currentSentence.segments.map((seg, idx) => (
              <span key={idx} className="inline-flex flex-col items-center">
                {showSpPinyin && (
                  <span className="text-xs text-[#78716C] h-4 mb-1">{seg.pinyin}</span>
                )}
                <span className="font-hanzi text-3xl sm:text-4xl text-[#1C1917]">
                  {seg.hanzi}
                </span>
              </span>
            ))}
          </div>

          <p className="text-xs text-[#57534E]">
            Lưu ý phát âm: {currentSentence.focusTipVi}
          </p>

          {/* Microphone Action */}
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {isListening ? (
              <button
                type="button"
                onClick={stopSpeakingTest}
                className="inline-flex items-center gap-2 px-6 py-3.5 text-sm font-semibold text-white bg-[#1C1917] hover:bg-[#292524] rounded-xl transition-colors cursor-pointer whitespace-nowrap"
              >
                <MicOff className="w-4 h-4" aria-hidden="true" />
                Đang nghe... Nhấn để dừng
              </button>
            ) : (
              <button
                type="button"
                onClick={startSpeakingTest}
                className="inline-flex items-center gap-2 px-6 py-3.5 text-sm font-semibold text-white bg-[#B91C1C] hover:bg-[#991B1B] rounded-xl transition-colors cursor-pointer whitespace-nowrap"
              >
                <Mic className="w-4 h-4" aria-hidden="true" />
                {speechRecSupported ? 'Bắt đầu nói cả câu (zh-CN)' : 'Kiểm tra micro nói cả câu'}
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                setSelfChecked((prev) => ({
                  ...prev,
                  [currentSentence.id]: !prev[currentSentence.id],
                }))
              }
              className={`inline-flex items-center gap-1.5 px-4 py-3.5 text-sm font-medium rounded-xl border transition-colors cursor-pointer whitespace-nowrap ${
                selfChecked[currentSentence.id]
                  ? 'border-[#047857] bg-[#ECFDF5] text-[#065F46]'
                  : 'border-[#D6D3D1] bg-white text-[#44403C] hover:bg-[#F5F5F4]'
              }`}
            >
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              {selfChecked[currentSentence.id] ? 'Đã luyện đạt câu này' : 'Đánh dấu đã đọc trôi chảy'}
            </button>
          </div>

          {micError && (
            <div className="p-4 bg-[#FEF2F2] border border-[#FECACA] rounded-lg text-xs text-[#991B1B] leading-relaxed">
              {micError}
            </div>
          )}

          {/* Recognition Evaluation Breakdown */}
          {evaluation && (
            <div className="pt-5 border-t border-[#E7E5E4] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs text-[#78716C]">Hệ thống nghe được:</p>
                  <p className="font-hanzi text-xl text-[#1C1917] mt-0.5">{transcript}</p>
                </div>
                <div className="text-right tabular-nums">
                  <p className="text-xs text-[#78716C]">Độ khớp từng chữ Hán</p>
                  <p
                    className={`text-2xl font-bold ${
                      evaluation.score >= 80
                        ? 'text-[#047857]'
                        : evaluation.score >= 50
                          ? 'text-[#B45309]'
                          : 'text-[#B91C1C]'
                    }`}
                  >
                    {evaluation.score}% ({evaluation.hits}/{evaluation.targetChars.length})
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {evaluation.targetChars.map((ch, i) => {
                  const ok = evaluation.matched[i];
                  return (
                    <span
                      key={`${ch}-${i}`}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border font-hanzi text-xl ${
                        ok
                          ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]'
                          : 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]'
                      }`}
                    >
                      {ch}
                      {ok ? (
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                    </span>
                  );
                })}
              </div>
            </div>
          )}

          {/* Sentence Navigation */}
          <div className="pt-4 border-t border-[#E7E5E4] flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                stopSpeakingTest();
                setTranscript('');
                setMicError(null);
                setSpIdx((i) => (i - 1 + speakingSentences.length) % speakingSentences.length);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-[#1C1917] bg-white border border-[#D6D3D1] hover:bg-[#F5F5F4] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              Câu trước
            </button>

            <button
              type="button"
              onClick={() => {
                stopSpeakingTest();
                setTranscript('');
                setMicError(null);
                setSpIdx((i) => (i + 1) % speakingSentences.length);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#1C1917] hover:bg-[#292524] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              Câu tiếp theo
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* TAB 2: KEYWORD WRITING + TIAN ZI GE HANDWRITING */}
      {subTab === 'writing' && currentKeyword && (
        <div className="bg-white border border-[#E7E5E4] rounded-xl p-6 sm:p-8 max-w-3xl mx-auto space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-[#78716C]">
                Nghe phát âm và nhìn nghĩa tiếng Việt, sau đó gõ hoặc tập viết từ khóa
              </p>
              <p className="mt-2 text-2xl sm:text-3xl font-bold text-[#1C1917]">
                {currentKeyword.meaningVi}
              </p>
              <p className="mt-1 text-xs text-[#57534E]">
                Từ loại: {currentKeyword.posVi}
                {showKwHint && (
                  <span className="ml-2 font-semibold text-[#B91C1C]">
                    · Gợi ý Pinyin: {currentKeyword.pinyin} ({cleanKwHanzi.length} chữ Hán)
                  </span>
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => speakChinese(cleanKwHanzi)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium text-white bg-[#B91C1C] hover:bg-[#991B1B] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Volume2 className="w-4 h-4" aria-hidden="true" />
              Nghe từ khóa
            </button>
          </div>

          {/* Keyword Input Form */}
          <form onSubmit={handleCheckKeyword} className="space-y-3">
            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={typedKeyword}
                onChange={(e) => {
                  setTypedKeyword(e.target.value);
                  if (kwResult !== 'idle') setKwResult('idle');
                }}
                placeholder="Gõ chữ Hán hoặc phiên âm Pinyin của từ khóa..."
                aria-label="Nhập từ khóa tiếng Trung"
                className="flex-1 min-h-[46px] px-4 py-2.5 text-base bg-white border border-[#D6D3D1] rounded-lg text-[#1C1917] placeholder:text-[#A8A29E] focus:outline-none focus:border-[#B91C1C]"
              />
              <button
                type="submit"
                disabled={!typedKeyword.trim()}
                className="px-5 py-2.5 text-sm font-medium text-white bg-[#1C1917] hover:bg-[#292524] disabled:bg-[#D6D3D1] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Kiểm tra từ khóa
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <button
                type="button"
                onClick={() => setShowKwHint((v) => !v)}
                className="inline-flex items-center gap-1 text-[#57534E] hover:text-[#1C1917] font-medium cursor-pointer"
              >
                <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
                {showKwHint ? 'Ẩn gợi ý Pinyin' : 'Xem gợi ý Pinyin'}
              </button>

              {kwResult === 'correct' && (
                <span className="inline-flex items-center gap-1.5 text-[#047857] font-semibold">
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  Chính xác: {cleanKwHanzi} ({currentKeyword.pinyin})
                </span>
              )}
              {kwResult === 'wrong' && (
                <span className="inline-flex items-center gap-1.5 text-[#B91C1C] font-semibold">
                  <XCircle className="w-4 h-4" aria-hidden="true" />
                  Chưa khớp — Đáp án đúng là {cleanKwHanzi} ({currentKeyword.pinyin})
                </span>
              )}
            </div>
          </form>

          {/* Tian Zi Ge Handwriting Canvas */}
          <div className="pt-4 border-t border-[#E7E5E4]">
            <HanziPracticeCanvas guideText={cleanKwHanzi} />
          </div>

          {/* Keyword Navigation */}
          <div className="pt-4 border-t border-[#E7E5E4] flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => moveKeyword(-1)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-[#1C1917] bg-white border border-[#D6D3D1] hover:bg-[#F5F5F4] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              Từ trước
            </button>
            <button
              type="button"
              onClick={() => {
                setTypedKeyword('');
                setKwResult('idle');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#57534E] hover:text-[#1C1917] cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Nhập lại
            </button>
            <button
              type="button"
              onClick={() => moveKeyword(1)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#1C1917] hover:bg-[#292524] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              Từ tiếp theo
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
