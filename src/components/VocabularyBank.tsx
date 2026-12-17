import { useMemo, useState } from 'react';
import { Search, Volume2 } from 'lucide-react';
import type { VocabEntry } from '../types/hanzi';
import {
  isChineseSpeechSupported,
  normalizeAnswerInput,
  speakChinese,
} from '../utils/speech';

interface VocabularyBankProps {
  vocabulary: VocabEntry[];
  activeLessonNumber: number;
}

export function VocabularyBank({
  vocabulary,
  activeLessonNumber,
}: VocabularyBankProps) {
  const [lessonFilter, setLessonFilter] = useState<string>('active');
  const [searchQuery, setSearchQuery] = useState('');

  const speechAvailable = useMemo(() => isChineseSpeechSupported(), []);

  const availableLessons = useMemo(() => {
    const nums = new Set<number>();
    for (const item of vocabulary) {
      for (const l of item.lessons) nums.add(l);
    }
    return Array.from(nums).sort((a, b) => a - b);
  }, [vocabulary]);

  const activeLessonCount = useMemo(
    () => vocabulary.filter((w) => w.lessons.includes(activeLessonNumber)).length,
    [vocabulary, activeLessonNumber]
  );

  const filtered = useMemo(() => {
    const q = normalizeAnswerInput(searchQuery);
    return vocabulary.filter((item) => {
      if (lessonFilter === 'active') {
        if (!item.lessons.includes(activeLessonNumber)) return false;
      } else if (lessonFilter !== 'all') {
        const target = Number(lessonFilter);
        if (!item.lessons.includes(target)) return false;
      }

      if (!q) return true;
      return (
        item.hanzi.includes(searchQuery.trim()) ||
        normalizeAnswerInput(item.pinyin).includes(q) ||
        normalizeAnswerInput(item.meaningVi).includes(q)
      );
    });
  }, [vocabulary, lessonFilter, activeLessonNumber, searchQuery]);

  const isSpecificLesson = lessonFilter !== 'active' && lessonFilter !== 'all';

  return (
    <section id="vocab" className="pt-14 border-t border-[#E7E5E4]">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1C1917]">
            Bảng từ vựng giáo trình (Bài 1–15)
          </h2>
          <p className="mt-1.5 text-sm text-[#57534E]">
            Toàn bộ từ vựng dùng trong các câu hỏi, bài đọc và luyện nói đều được đối chiếu nghiêm ngặt từ bảng {vocabulary.length} từ này.
          </p>
        </div>
        <p className="text-sm text-[#57534E] tabular-nums">
          Hiển thị <strong className="text-[#1C1917]">{filtered.length}</strong> từ vựng
        </p>
      </div>

      {/* Filter & Search controls */}
      <div className="mt-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 p-1 bg-[#F5F5F4] rounded-lg">
            <button
              type="button"
              onClick={() => setLessonFilter('active')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                lessonFilter === 'active'
                  ? 'bg-white text-[#1C1917] shadow-xs'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              Bài {activeLessonNumber} đang học ({activeLessonCount})
            </button>
            <button
              type="button"
              onClick={() => setLessonFilter('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                lessonFilter === 'all'
                  ? 'bg-white text-[#1C1917] shadow-xs'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              Toàn bộ ({vocabulary.length})
            </button>
          </div>

          <select
            value={isSpecificLesson ? lessonFilter : ''}
            onChange={(e) => {
              if (e.target.value) setLessonFilter(e.target.value);
            }}
            aria-label="Lọc từ vựng theo bài học"
            className={`px-3 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer focus:outline-none focus:border-[#B91C1C] ${
              isSpecificLesson
                ? 'bg-white border-[#B91C1C] text-[#1C1917]'
                : 'bg-white border-[#D6D3D1] text-[#57534E]'
            }`}
          >
            <option value="">Chọn nhanh từng bài (1–{availableLessons[availableLessons.length - 1] ?? 15})...</option>
            {availableLessons.map((num) => (
              <option key={num} value={String(num)}>
                Bài {num} ({vocabulary.filter((w) => w.lessons.includes(num)).length} từ)
              </option>
            ))}
          </select>
        </div>

        <div className="relative w-full lg:w-80">
          <Search
            className="w-4 h-4 text-[#78716C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm Hán tự, Pinyin hoặc nghĩa Việt..."
            aria-label="Tìm kiếm từ vựng"
            className="w-full pl-10 pr-4 py-2 text-sm bg-white border border-[#D6D3D1] rounded-lg text-[#1C1917] placeholder:text-[#A8A29E] focus:outline-none focus:border-[#B91C1C]"
          />
        </div>
      </div>

      {/* Vocabulary Table */}
      <div className="mt-6 bg-white border border-[#E7E5E4] rounded-xl overflow-hidden">
        <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-[#FAFAF9] border-b border-[#E7E5E4] sticky top-0 z-10">
              <tr className="text-xs font-semibold text-[#57534E]">
                <th className="py-3 px-4 w-28">Chữ Hán</th>
                <th className="py-3 px-4 w-44">Pinyin</th>
                <th className="py-3 px-4 w-40">Từ loại</th>
                <th className="py-3 px-4">Nghĩa tiếng Việt</th>
                <th className="py-3 px-4 w-24 text-right">Bài</th>
                {speechAvailable && <th className="py-3 px-4 w-16 text-right">Nghe</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F5F5F4] text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={speechAvailable ? 6 : 5}
                    className="py-10 px-4 text-center text-[#78716C]"
                  >
                    Không tìm thấy từ vựng phù hợp với từ khóa "{searchQuery}".
                  </td>
                </tr>
              ) : (
                filtered.map((item) => (
                  <tr
                    key={item.id}
                    className="hover:bg-[#FAFAF9] transition-colors"
                  >
                    <td className="py-3 px-4 font-hanzi text-xl font-medium text-[#1C1917] whitespace-nowrap">
                      {item.hanzi}
                    </td>
                    <td className="py-3 px-4 text-[#B91C1C] font-medium whitespace-nowrap">
                      {item.pinyin}
                    </td>
                    <td className="py-3 px-4 text-[#57534E] whitespace-nowrap">
                      {item.posVi}
                      {item.posRaw ? ` (${item.posRaw})` : ''}
                    </td>
                    <td className="py-3 px-4 text-[#1C1917]">{item.meaningVi}</td>
                    <td className="py-3 px-4 text-right text-[#57534E] tabular-nums whitespace-nowrap">
                      Bài {item.lessons.join(', ')}
                    </td>
                    {speechAvailable && (
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => speakChinese(item.hanzi)}
                          aria-label={`Phát âm ${item.hanzi}`}
                          className="p-2 text-[#57534E] hover:text-[#1C1917] hover:bg-[#F5F5F4] rounded-md transition-colors cursor-pointer"
                        >
                          <Volume2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
