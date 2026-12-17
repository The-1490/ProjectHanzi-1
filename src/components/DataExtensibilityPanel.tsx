import { useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  FolderGit2,
  HardDrive,
  RefreshCw,
  Upload,
  XCircle,
} from 'lucide-react';
import type { LessonData, ManifestData, VocabEntry } from '../types/hanzi';
import {
  createLessonJsonTemplate,
  getDefaultDataBaseUrl,
  validateLessonPayload,
} from '../services/dataProvider';
import { activeProgressAdapter } from '../services/progressAdapter';

interface DataExtensibilityPanelProps {
  manifest: ManifestData;
  vocabulary: VocabEntry[];
  dataBaseUrl: string;
  onChangeDataBaseUrl: (nextBaseUrl: string) => Promise<void>;
  onImportCustomLesson: (lesson: LessonData) => void;
}

export function DataExtensibilityPanel({
  manifest,
  vocabulary,
  dataBaseUrl,
  onChangeDataBaseUrl,
  onImportCustomLesson,
}: DataExtensibilityPanelProps) {
  const [urlInput, setUrlInput] = useState(dataBaseUrl);
  const [urlStatus, setUrlStatus] = useState<{ type: 'ok' | 'err'; message: string } | null>(null);
  const [isLoadingUrl, setIsLoadingUrl] = useState(false);

  const nextLessonNumber =
    manifest.lessons.length > 0
      ? Math.max(...manifest.lessons.map((l) => l.lessonNumber)) + 1
      : 16;
  const [templateLessonNumber, setTemplateLessonNumber] = useState(nextLessonNumber);
  const [importStatus, setImportStatus] = useState<{ type: 'ok' | 'err'; message: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const templateOptions = [
    {
      id: `lesson-${nextLessonNumber}`,
      lessonNumber: nextLessonNumber,
      label: `Bài ${nextLessonNumber}: Bài mở rộng mới (Tập 2 / bổ sung)`,
    },
    ...manifest.lessons.map((l) => ({
      id: l.id,
      lessonNumber: l.lessonNumber,
      label: `${l.title} (${l.wordCount} từ)`,
    })),
  ];

  const handleApplyUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = urlInput.trim();
    if (!trimmed) return;
    setIsLoadingUrl(true);
    setUrlStatus(null);
    try {
      await onChangeDataBaseUrl(trimmed);
      setUrlStatus({
        type: 'ok',
        message: `Đã tải thành công ngân hàng bài học từ ${trimmed}`,
      });
    } catch (err) {
      setUrlStatus({
        type: 'err',
        message:
          err instanceof Error
            ? err.message
            : 'Không thể kết nối tới nguồn JSON đã nhập. Kiểm tra lại đường dẫn hoặc CORS.',
      });
    } finally {
      setIsLoadingUrl(false);
    }
  };

  const handleResetRepoUrl = async () => {
    const defaultUrl = getDefaultDataBaseUrl();
    setUrlInput(defaultUrl);
    setIsLoadingUrl(true);
    setUrlStatus(null);
    try {
      await onChangeDataBaseUrl(defaultUrl);
      setUrlStatus({
        type: 'ok',
        message: 'Đã khôi phục về nguồn dữ liệu mặc định trong kho GitHub (./data).',
      });
    } catch {
      setUrlStatus({
        type: 'err',
        message: 'Không thể tải lại nguồn dữ liệu mặc định.',
      });
    } finally {
      setIsLoadingUrl(false);
    }
  };

  const handleDownloadTemplate = () => {
    const meta = manifest.lessons.find((l) => l.lessonNumber === templateLessonNumber);
    const lessonVocab = vocabulary.filter((w) => w.lessons.includes(templateLessonNumber));
    const template = createLessonJsonTemplate(
      templateLessonNumber,
      meta?.title ?? `Bài ${templateLessonNumber}`,
      lessonVocab
    );
    const blob = new Blob([JSON.stringify(template, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lesson-${String(templateLessonNumber).padStart(2, '0')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileImport = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setImportStatus(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const check = validateLessonPayload(parsed, manifest.maxQuestionsPerLesson);
      if (!check.valid) {
        setImportStatus({
          type: 'err',
          message: check.errors.join(' '),
        });
      } else {
        onImportCustomLesson(parsed as LessonData);
        setImportStatus({
          type: 'ok',
          message: `Đã nạp thử "${(parsed as LessonData).title}" (${check.questionCount} câu hỏi). Bạn có thể luyện tập ngay ở khu vực phía trên.`,
        });
      }
    } catch {
      setImportStatus({
        type: 'err',
        message: 'Không thể đọc tệp JSON. Vui lòng kiểm tra cú pháp JSON hợp lệ.',
      });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <section id="extensibility" className="pt-14 border-t border-[#E7E5E4]">
      <div className="max-w-3xl">
        <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1C1917]">
          Nguồn dữ liệu &amp; Mở rộng bài học mới
        </h2>
        <p className="mt-2 text-sm text-[#57534E] leading-relaxed">
          Toàn bộ ngân hàng từ vựng (432 từ) và bộ đề đủ 15 bài (Bài 1–15) được tách riêng dưới dạng các tệp JSON độc lập trong{' '}
          <code className="font-mono text-xs text-[#1C1917]">public/data/</code>, sẵn sàng chạy trực tiếp trên GitHub Pages hoặc cập nhật từ nguồn lưu trữ ngoài.
        </p>
      </div>

      {/* Direct Repository & Drive Links */}
      <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white border border-[#E7E5E4] rounded-xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-[#1C1917]">
              <FolderGit2 className="w-4 h-4 text-[#B91C1C]" aria-hidden="true" />
              Kho mã nguồn &amp; Dữ liệu GitHub
            </div>
            <p className="mt-2 text-sm text-[#57534E] leading-relaxed">
              Mỗi bài học là một tệp JSON riêng (<code className="font-mono text-xs">lessons/lesson-01.json</code> →{' '}
              <code className="font-mono text-xs">lesson-15.json</code>) được đăng ký trong{' '}
              <code className="font-mono text-xs">manifest.json</code>. Thêm bài mới chỉ cần push 1 tệp JSON mà không cần sửa code giao diện.
            </p>
          </div>
          <div className="mt-5 pt-4 border-t border-[#F5F5F4] flex items-center justify-between gap-3">
            <span className="font-mono text-xs text-[#78716C] truncate">
              The-1490/ProjectHanzi-1
            </span>
            <a
              href={manifest.repositories.github}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B91C1C] hover:text-[#991B1B] whitespace-nowrap shrink-0"
            >
              Mở GitHub
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          </div>
        </div>

        <div className="bg-white border border-[#E7E5E4] rounded-xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-[#1C1917]">
              <HardDrive className="w-4 h-4 text-[#B91C1C]" aria-hidden="true" />
              Thư mục Google Drive lưu trữ bộ đề
            </div>
            <p className="mt-2 text-sm text-[#57534E] leading-relaxed">
              Dùng để lưu trữ bảng từ vựng CSV gốc, bản nháp đề thi, đoạn văn đọc hiểu và tài liệu biên soạn bổ sung trước khi xuất JSON đưa lên website.
            </p>
          </div>
          <div className="mt-5 pt-4 border-t border-[#F5F5F4] flex items-center justify-between gap-3">
            <span className="text-xs text-[#78716C] truncate">
              Thư mục dữ liệu dùng chung
            </span>
            <a
              href={manifest.repositories.googleDrive}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B91C1C] hover:text-[#991B1B] whitespace-nowrap shrink-0"
            >
              Mở Google Drive
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>

      {/* Interactive Tools: Connect Custom Base URL + Create/Test New Lesson JSON */}
      <div className="mt-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Remote Base URL Loader */}
        <div className="bg-white border border-[#E7E5E4] rounded-xl p-6">
          <h3 className="text-base font-semibold text-[#1C1917]">
            01. Kết nối nguồn JSON từ xa (GitHub Raw / Static Folder)
          </h3>
          <p className="mt-1.5 text-sm text-[#57534E]">
            Website mặc định đọc trực tiếp từ <code className="font-mono text-xs">./data</code>. Bạn có thể trỏ sang đường dẫn GitHub Raw để cập nhật đề bài tức thì.
          </p>

          <form onSubmit={handleApplyUrl} className="mt-4 space-y-3">
            <input
              type="text"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="https://raw.githubusercontent.com/The-1490/ProjectHanzi-1/main/public/data"
              aria-label="Đường dẫn thư mục dữ liệu JSON"
              className="w-full px-3.5 py-2 text-xs font-mono bg-[#FAFAF9] border border-[#D6D3D1] rounded-lg text-[#1C1917] focus:outline-none focus:border-[#B91C1C]"
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="submit"
                disabled={isLoadingUrl}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#1C1917] hover:bg-[#292524] disabled:bg-[#A8A29E] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoadingUrl ? 'animate-spin' : ''}`} aria-hidden="true" />
                Tải lại từ nguồn này
              </button>
              <button
                type="button"
                onClick={handleResetRepoUrl}
                disabled={isLoadingUrl}
                className="px-3.5 py-2 text-xs font-medium text-[#57534E] hover:text-[#1C1917] border border-[#D6D3D1] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                Dùng dữ liệu mặc định
              </button>
            </div>
          </form>

          {urlStatus && (
            <div
              className={`mt-4 flex items-start gap-2 text-xs ${
                urlStatus.type === 'ok' ? 'text-[#047857]' : 'text-[#B91C1C]'
              }`}
            >
              {urlStatus.type === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              ) : (
                <XCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              )}
              <span>{urlStatus.message}</span>
            </div>
          )}
        </div>

        {/* Template Export + Live JSON Preview Tester */}
        <div className="bg-white border border-[#E7E5E4] rounded-xl p-6">
          <h3 className="text-base font-semibold text-[#1C1917]">
            02. Tạo mẫu &amp; Chạy thử Bài mới (Bài {nextLessonNumber}+ hoặc chỉnh sửa bài cũ)
          </h3>
          <p className="mt-1.5 text-sm text-[#57534E]">
            Tải tệp JSON mẫu đầy đủ (trắc nghiệm, hoàn chỉnh câu nhiều chỗ trống, nối từ, luyện nói và đọc hiểu), hoặc nạp thử tệp JSON để kiểm tra quy tắc ≤ 20 câu ngay trên trình duyệt.
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            <select
              value={templateLessonNumber}
              onChange={(e) => setTemplateLessonNumber(Number(e.target.value))}
              aria-label="Chọn bài học để tạo mẫu JSON"
              className="px-3 py-2 text-xs font-medium bg-[#FAFAF9] border border-[#D6D3D1] rounded-lg text-[#1C1917] focus:outline-none focus:border-[#B91C1C] max-w-full"
            >
              {templateOptions.map((opt) => (
                <option key={opt.id} value={opt.lessonNumber}>
                  {opt.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#1C1917] bg-white border border-[#D6D3D1] hover:bg-[#F5F5F4] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Tải mẫu JSON
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleFileImport}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#B91C1C] hover:bg-[#991B1B] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              Nạp thử file JSON
            </button>
          </div>

          {importStatus && (
            <div
              className={`mt-4 flex items-start gap-2 text-xs ${
                importStatus.type === 'ok' ? 'text-[#047857]' : 'text-[#B91C1C]'
              }`}
            >
              {importStatus.type === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              ) : (
                <XCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              )}
              <span>{importStatus.message}</span>
            </div>
          )}
        </div>
      </div>

      {/* Future Persistence Readiness Note */}
      <div className="mt-6 bg-[#F5F5F4] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-[#57534E]">
        <div>
          <span className="font-semibold text-[#1C1917]">Kiến trúc lưu trữ người dùng sẵn sàng mở rộng: </span>
          Hiện tại ứng dụng chạy ở chế độ phiên tạm (<code className="font-mono text-[#1C1917]">{activeProgressAdapter.adapterName}</code> — không lưu dữ liệu cá nhân). Khi cần lưu tiến độ học viên, chỉ cần thay thế adapter tại{' '}
          <code className="font-mono text-[#1C1917]">src/services/progressAdapter.ts</code>.
        </div>
        <span className="font-mono text-[#78716C] whitespace-nowrap shrink-0">
          Validate CLI: node scripts/validate-data.mjs
        </span>
      </div>
    </section>
  );
}
