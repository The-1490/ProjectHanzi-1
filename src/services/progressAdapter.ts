import type { LessonSessionSummary } from '../types/hanzi';

/**
 * Giao diện chuẩn hóa cho tầng lưu trữ tiến độ người dùng trong tương lai.
 * Hiện tại ứng dụng chạy ở chế độ SessionOnlyProgressAdapter (không lưu dữ liệu người dùng xuống trình duyệt hay máy chủ).
 * Sau này chỉ cần thay đổi 1 dòng khởi tạo adapter bên dưới sang Firebase / Supabase / REST API
 * mà không cần sửa bất kỳ thành phần giao diện nào.
 */
export interface UserProgressAdapter {
  readonly adapterName: string;
  readonly isPersistent: boolean;
  getSessionSummaries(): Promise<LessonSessionSummary[]>;
  recordSessionSummary(summary: LessonSessionSummary): Promise<void>;
  getMasteredVocabIds(lessonNumber: number): Promise<string[]>;
  setVocabMastered(lessonNumber: number, vocabId: string, mastered: boolean): Promise<void>;
  resetSession(): Promise<void>;
}

/**
 * Adapter mặc định (chỉ giữ trạng thái trong phiên làm việc hiện tại, không lưu dữ liệu người dùng).
 */
export class SessionOnlyProgressAdapter implements UserProgressAdapter {
  readonly adapterName = 'session-memory';
  readonly isPersistent = false;

  private summaries: LessonSessionSummary[] = [];
  private masteredByLesson = new Map<number, Set<string>>();

  async getSessionSummaries(): Promise<LessonSessionSummary[]> {
    return [...this.summaries];
  }

  async recordSessionSummary(summary: LessonSessionSummary): Promise<void> {
    this.summaries.unshift(summary);
  }

  async getMasteredVocabIds(lessonNumber: number): Promise<string[]> {
    return [...(this.masteredByLesson.get(lessonNumber) ?? [])];
  }

  async setVocabMastered(
    lessonNumber: number,
    vocabId: string,
    mastered: boolean
  ): Promise<void> {
    const current = this.masteredByLesson.get(lessonNumber) ?? new Set<string>();
    if (mastered) {
      current.add(vocabId);
    } else {
      current.delete(vocabId);
    }
    this.masteredByLesson.set(lessonNumber, current);
  }

  async resetSession(): Promise<void> {
    this.summaries = [];
    this.masteredByLesson.clear();
  }
}

export const activeProgressAdapter: UserProgressAdapter = new SessionOnlyProgressAdapter();
