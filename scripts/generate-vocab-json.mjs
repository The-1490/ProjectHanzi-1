import fs from 'node:fs';
import path from 'node:path';

const csvPath = path.resolve(
  'public/assets/aistudio/B_ng_t__v_ng_-_Luy_n_n_i_ti_ng_Trung_Qu_c_c_p_t_c__T_p_1__f6163c24'
);
const outVocabPath = path.resolve('public/data/vocabulary.json');
const outCsvCopyPath = path.resolve('public/data/vocabulary-source.csv');

// Accurate Vietnamese meanings for all Lessons 1–5 words (102 words) plus key Lesson 6–15 entries
const MEANINGS_VI = {
  // Bài 1
  '不客气|1': 'Đừng khách sáo, không có gì',
  '不|1': 'Không (phó từ phủ định)',
  '读|1': 'Đọc',
  '对不起|1': 'Xin lỗi',
  '好|1': 'Tốt, khỏe, hay',
  '进|1': 'Vào, tiến vào',
  '客气|1': 'Khách sáo, lịch sự',
  '老师|1': 'Thầy giáo, cô giáo',
  '没关系|1': 'Không sao đâu, không có gì',
  '你|1': 'Bạn, anh, chị',
  '你好|1': 'Xin chào',
  '你们|1': 'Các bạn',
  '您|1': 'Ngài, ông, bà (kính trọng)',
  '请|1': 'Mời, xin mời',
  '说|1': 'Nói',
  '听|1': 'Nghe',
  '写|1': 'Viết',
  '谢谢|1': 'Cảm ơn',
  '再见|1': 'Tạm biệt',
  '坐|1': 'Ngồi',

  // Bài 2
  '爱人|2': 'Vợ / chồng (người bạn đời)',
  '爸爸|2': 'Bố, ba',
  '弟弟|2': 'Em trai',
  '都|2': 'Đều (phó từ)',
  '饿|2': 'Đói',
  '哥哥|2': 'Anh trai',
  '很|2': 'Rất',
  '姐姐|2': 'Chị gái',
  '渴|2': 'Khát',
  '累|2': 'Mệt',
  '妈妈|2': 'Mẹ, má',
  '吗|2': 'Không? (trợ từ nghi vấn cuối câu)',
  '忙|2': 'Bận, bận rộn',
  '妹妹|2': 'Em gái',
  '呢|2': 'Thì sao? Còn... thì sao? (trợ từ)',
  '他|2': 'Anh ấy, ông ấy',
  '他们|2': 'Họ, các anh ấy',
  '她|2': 'Cô ấy, chị ấy',
  '我|2': 'Tôi, mình',
  '也|2': 'Cũng',

  // Bài 3
  '包子|3': 'Bánh bao',
  '本子|3': 'Quyển vở, sổ tay',
  '笔|3': 'Bút',
  '茶|3': 'Trà',
  '吃|3': 'Ăn',
  '词典|3': 'Từ điển',
  '喝|3': 'Uống',
  '饺子|3': 'Bánh chẻo (sủi cảo)',
  '咖啡|3': 'Cà phê',
  '矿泉水|3': 'Nước khoáng',
  '买|3': 'Mua',
  '米饭|3': 'Cơm',
  '面包|3': 'Bánh mì',
  '面条|3': 'Mì sợi',
  '牛奶|3': 'Sữa bò',
  '啤酒|3': 'Bia',
  '什么|3': 'Cái gì, gì',
  '书|3': 'Sách',
  '书包|3': 'Cặp sách, ba lô',

  // Bài 4
  '八|4': 'Số tám (8)',
  '百|4': 'Trăm (100)',
  '杯|4': 'Cốc, ly, tách',
  '本|4': 'Quyển, cuốn (lượng từ cho sách, vở)',
  '多少|4': 'Bao nhiêu',
  '二|4': 'Số hai (2)',
  '分|4': 'Xu (đơn vị tiền tệ) / Phút',
  '个|4': 'Cái, chiếc, người (lượng từ chung)',
  '换|4': 'Đổi (tiền, đồ vật)',
  '九|4': 'Số chín (9)',
  '块（元）|4': 'Đồng, tệ (đơn vị tiền tệ)',
  '两|4': 'Hai (dùng trước lượng từ)',
  '六|4': 'Số sáu (6)',
  '毛（角）|4': 'Hào (1/10 tệ)',
  '美元|4': 'Đô la Mỹ (USD)',
  '瓶|4': 'Chai, bình, lọ',
  '七|4': 'Số bảy (7)',
  '钱|4': 'Tiền',
  '三|4': 'Số ba (3)',
  '十|4': 'Số mười (10)',
  '四|4': 'Số bốn (4)',
  '五|4': 'Số năm (5)',
  '要|4': 'Muốn, cần',
  '一|4': 'Số một (1)',

  // Bài 5
  '办公室|5': 'Văn phòng',
  '号|5': 'Số (số phòng, số tòa nhà)',
  '就|5': 'Chính là, ngay (phó từ nhấn mạnh)',
  '留学生|5': 'Lưu học sinh',
  '楼|5': 'Tòa nhà, tầng lầu',
  '哪儿|5': 'Ở đâu, chỗ nào',
  '那儿|5': 'Ở kia, chỗ kia',
  '请问|5': 'Xin hỏi',
  '去|5': 'Đi',
  '商店|5': 'Cửa hàng',
  '食堂|5': 'Nhà ăn, căng tin',
  '书店|5': 'Hiệu sách',
  '宿舍|5': 'Ký túc xá',
  '图书馆|5': 'Thư viện',
  '医院|5': 'Bệnh viện',
  '银行|5': 'Ngân hàng',
  '邮局|5': 'Bưu điện',
  '在|5': 'Ở, tại',
  '知道|5': 'Biết',

  // Bài 6-15 concise meanings (subset + general reference)
  '班|6': 'Lớp học',
  '聪明|6': 'Thông minh',
  '大|6': 'To, lớn',
  '的|6': 'Của (trợ từ kết cấu)',
  '高兴|6': 'Vui vẻ, phấn khởi',
  '汉语|6': 'Tiếng Hán',
  '和|6': 'Và, cùng với',
  '厚|6': 'Dày',
  '极了|6': 'Vô cùng, cực kỳ',
  '教室|6': 'Phòng học',
  '介绍|6': 'Giới thiệu',
  '看|6': 'Nhìn, xem, đọc',
  '可爱|6': 'Đáng yêu',
  '来|6': 'Đến, tới',
  '那|6': 'Kia, đó',
  '女儿|6': 'Con gái',
  '朋友|6': 'Bạn bè',
  '漂亮|6': 'Xinh đẹp',
  '人|6': 'Người',
  '认识|6': 'Quen biết',
  '是|6': 'Là',
  '帅|6': 'Đẹp trai',
  '同学|6': 'Bạn học',
  '我们|6': 'Chúng tôi, chúng ta',
  '小|6': 'Nhỏ, bé',
  '新|6': 'Mới',
  '学生|6': 'Học sinh, sinh viên',
  '学习|6': 'Học tập',
  '一下儿|6': 'Một chút, một lát',
  '这|6': 'Này, đây'
};

const POS_VI = {
  '名': 'Danh từ',
  '动': 'Động từ',
  '形': 'Tính từ',
  '副': 'Phó từ',
  '代': 'Đại từ',
  '数': 'Số từ',
  '量': 'Lượng từ',
  '助': 'Trợ từ',
  '介': 'Giới từ',
  '连': 'Liên từ',
  '助动': 'Động từ năng nguyện',
  '尾': 'Hậu tố',
  '头': 'Tiền tố',
  '数量': 'Số lượng từ'
};

function expandPos(rawPos) {
  if (!rawPos) return 'Cụm từ cố định';
  return rawPos
    .split('/')
    .map((p) => POS_VI[p.trim()] || p.trim())
    .join(' / ');
}

const raw = fs.readFileSync(csvPath, 'utf-8').replace(/^\uFEFF/, '');
fs.copyFileSync(csvPath, outCsvCopyPath);

const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
const items = [];

for (let i = 1; i < lines.length; i++) {
  const parts = lines[i].split(',');
  if (parts.length < 5) continue;
  const group = parts[0].trim();
  const hanzi = parts[1].trim();
  const pinyin = parts[2].trim();
  const posRaw = parts[3].trim();
  const lessonStr = parts[4].trim();
  const lessons = lessonStr
    .split('、')
    .map((n) => parseInt(n.trim(), 10))
    .filter((n) => !Number.isNaN(n));
  const primaryLesson = lessons[0] || 0;
  const key = `${hanzi}|${primaryLesson}`;
  const meaningVi = MEANINGS_VI[key] || '(Chưa cập nhật nghĩa — thuộc bài mở rộng)';

  items.push({
    id: `w${String(i).padStart(3, '0')}`,
    group,
    hanzi,
    pinyin,
    posRaw,
    posVi: expandPos(posRaw),
    lesson: primaryLesson,
    lessons,
    meaningVi
  });
}

fs.writeFileSync(outVocabPath, JSON.stringify(items, null, 2) + '\n', 'utf-8');

const counts = {};
for (const item of items) {
  for (const l of item.lessons) {
    counts[l] = (counts[l] || 0) + 1;
  }
}
console.log('Generated vocabulary.json with', items.length, 'entries.');
console.log('Lesson counts (1-5):', [1, 2, 3, 4, 5].map((n) => `L${n}:${counts[n]}`).join(', '));
