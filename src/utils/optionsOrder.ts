import type { AnswerOrderMode } from '../types/hanzi';

/**
 * Sắp xếp danh sách đáp án trắc nghiệm theo chế độ:
 * - 'shuffle': Xáo trộn liên tục ngẫu nhiên giữa A, B, C, D (mặc định).
 * - 'default-a': Đưa đáp án đúng lên vị trí đầu tiên (câu A) để đối chiếu/kiểm tra nhanh.
 */
export function orderOptions<T>(
  options: readonly T[],
  isCorrect: (option: T) => boolean,
  mode: AnswerOrderMode
): T[] {
  const list = [...options];
  if (mode === 'default-a') {
    const correctIdx = list.findIndex(isCorrect);
    if (correctIdx > 0) {
      const [correctItem] = list.splice(correctIdx, 1);
      list.unshift(correctItem);
    }
    return list;
  }

  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}
