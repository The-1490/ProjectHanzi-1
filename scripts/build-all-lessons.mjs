import fs from 'node:fs';
import path from 'node:path';

const dataDir = path.resolve('public/data');
const lessonsDir = path.join(dataDir, 'lessons');
fs.mkdirSync(lessonsDir, { recursive: true });

const vocab = JSON.parse(fs.readFileSync(path.join(dataDir, 'vocabulary.json'), 'utf-8'));

function stripTone(str) {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function cleanHanzi(h) {
  return h.replace(/（.*?）/g, '').trim();
}

// Build lookup of hanzi -> entry (preferring lowest lesson for stable pinyin, plus variants like 块/元, 毛/角, 号/日, 没/没有, 零/〇)
const vocabByHanzi = new Map();
for (const entry of vocab) {
  const variants = [entry.hanzi];
  const m = entry.hanzi.match(/^(.+?)（(.+?)）$/);
  if (m) {
    variants.push(m[1], m[2]);
    if (entry.hanzi === '没（有）') variants.push('没有');
  }
  for (const v of variants) {
    if (!vocabByHanzi.has(v)) {
      let py = entry.pinyin;
      if (v === '块') py = 'kuài';
      else if (v === '元') py = 'yuán';
      else if (v === '毛') py = 'máo';
      else if (v === '角') py = 'jiǎo';
      else if (v === '没') py = 'méi';
      else if (v === '没有') py = 'méiyǒu';
      else if (v === '零') py = 'líng';
      else if (v === '日') py = 'rì';
      else if (v === '号') py = 'hào';
      else if (v === '星期天') py = 'xīngqītiān';
      else if (v === '星期日') py = 'xīngqīrì';
      else if (v === '找') py = 'zhǎo';
      else if (v === '谁') py = 'shéi';
      vocabByHanzi.set(v, { ...entry, hanzi: v, pinyin: py });
    }
  }
}

const PUNCT = new Set(['，', '。', '！', '？', '、', '：', '——', '……', ' ']);

// Helper: parse a space-separated Chinese sentence where blanks are marked like "[您]"
function makeSegments(tokenStr) {
  const rawTokens = tokenStr.trim().split(/\s+/);
  let blankIdx = 0;
  const segments = [];
  for (const tok of rawTokens) {
    const isBlank = tok.startsWith('[') && tok.endsWith(']');
    const word = isBlank ? tok.slice(1, -1) : tok;
    if (PUNCT.has(word)) {
      segments.push({ hanzi: word, pinyin: '' });
      continue;
    }
    const info = vocabByHanzi.get(word);
    if (!info) {
      throw new Error(`Unknown vocab token "${word}" in "${tokenStr}"`);
    }
    if (isBlank) {
      segments.push({ hanzi: word, pinyin: info.pinyin, isBlank: true, blankIndex: blankIdx++ });
    } else {
      segments.push({ hanzi: word, pinyin: info.pinyin });
    }
  }
  return segments;
}

function makeSentenceQ(id, lessonNum, contextVi, tokenStr, optionSets, translationVi, noteVi) {
  const segments = makeSegments(tokenStr);
  const blankSegs = segments.filter((s) => s.isBlank);
  if (blankSegs.length !== optionSets.length) {
    throw new Error(
      `Lesson ${lessonNum} ${id}: blank count (${blankSegs.length}) != optionSets (${optionSets.length})`
    );
  }
  const blanks = blankSegs.map((seg, idx) => {
    const opts = optionSets[idx].map((h) => {
      const info = vocabByHanzi.get(h);
      if (!info) throw new Error(`Unknown option "${h}" in Lesson ${lessonNum} ${id}`);
      return { hanzi: h, pinyin: info.pinyin };
    });
    if (!opts.some((o) => o.hanzi === seg.hanzi)) {
      throw new Error(`Answer "${seg.hanzi}" missing from options in Lesson ${lessonNum} ${id}`);
    }
    const pyClean = seg.pinyin.replace(/\s+/g, ' ').trim();
    const acceptedInputs = Array.from(
      new Set([
        seg.hanzi,
        pyClean,
        stripTone(pyClean),
        stripTone(pyClean).replace(/\s+/g, ''),
      ])
    );
    return {
      index: idx,
      answerHanzi: seg.hanzi,
      answerPinyin: seg.pinyin,
      acceptedInputs,
      options: opts,
    };
  });

  // Legacy first-blank aliases kept for backward compatibility
  const first = blanks[0];
  return {
    id,
    contextVi,
    segments,
    blanks,
    options: first.options,
    answerHanzi: first.answerHanzi,
    answerPinyin: first.answerPinyin,
    acceptedInputs: first.acceptedInputs,
    translationVi,
    noteVi,
  };
}

function makeSpeaking(id, tokenStr, translationVi, focusTipVi) {
  return {
    id,
    segments: makeSegments(tokenStr),
    translationVi,
    focusTipVi,
  };
}

function makeReading(title, type, linesSpec, questions) {
  return {
    title,
    type,
    lines: linesSpec.map(([speaker, tokenStr, translationVi]) => ({
      speaker,
      segments: makeSegments(tokenStr),
      translationVi,
    })),
    questions,
  };
}

function buildCuratedQuiz(lessonNum) {
  const lessonWords = vocab.filter((w) => w.lessons.includes(lessonNum));
  const picked = [];
  const step = Math.max(1, Math.floor(lessonWords.length / 8));
  for (let i = 0; i < lessonWords.length && picked.length < 8; i += step) {
    picked.push(lessonWords[i]);
  }
  for (const w of lessonWords) {
    if (picked.length >= 8) break;
    if (!picked.includes(w)) picked.push(w);
  }
  const directions = [
    'hanzi-to-pinyin',
    'hanzi-to-meaning',
    'meaning-to-hanzi',
    'pinyin-to-hanzi',
  ];

  return picked.map((word, idx) => {
    const direction = directions[idx % directions.length];
    const distractors = lessonWords
      .filter((w) => w.id !== word.id)
      .slice(0, 12);
    // Deterministic diverse selection of 3 distractors
    const chosenDist = [];
    for (let k = 1; k <= distractors.length && chosenDist.length < 3; k++) {
      const candidate = distractors[(idx * 3 + k) % distractors.length];
      if (!chosenDist.includes(candidate) && candidate.meaningVi !== word.meaningVi && candidate.pinyin !== word.pinyin) {
        chosenDist.push(candidate);
      }
    }
    const cleanW = cleanHanzi(word.hanzi);
    let prompt = cleanW;
    let promptSub = 'Chọn phiên âm Pinyin đúng cho chữ Hán';
    let answer = word.pinyin;
    let options = [];
    if (direction === 'hanzi-to-pinyin') {
      prompt = cleanW;
      promptSub = 'Chọn phiên âm Pinyin đúng cho chữ Hán';
      answer = word.pinyin;
      options = [word.pinyin, ...chosenDist.map((d) => d.pinyin)];
    } else if (direction === 'hanzi-to-meaning') {
      prompt = cleanW;
      promptSub = 'Chọn nghĩa tiếng Việt đúng';
      answer = word.meaningVi;
      options = [word.meaningVi, ...chosenDist.map((d) => d.meaningVi)];
    } else if (direction === 'meaning-to-hanzi') {
      prompt = word.meaningVi;
      promptSub = 'Chọn chữ Hán tương ứng';
      answer = cleanW;
      options = [cleanW, ...chosenDist.map((d) => cleanHanzi(d.hanzi))];
    } else {
      prompt = word.pinyin;
      promptSub = 'Chọn chữ Hán khớp với phiên âm Pinyin';
      answer = cleanW;
      options = [cleanW, ...chosenDist.map((d) => cleanHanzi(d.hanzi))];
    }

    return {
      id: `l${lessonNum}-q${idx + 1}`,
      direction,
      prompt,
      promptSub,
      options,
      answer,
      meaningVi: word.meaningVi,
      hanzi: cleanW,
      pinyin: word.pinyin,
    };
  });
}

function buildMatchingSets(lessonNum, title1, title2) {
  const lessonWords = vocab.filter((w) => w.lessons.includes(lessonNum));
  const set1 = lessonWords.slice(0, 5);
  const set2 = lessonWords.slice(5, 10);
  return [
    {
      id: `l${lessonNum}-m1`,
      title: `Lượt 1: ${title1}`,
      pairs: set1.map((w, i) => ({
        id: `p${i + 1}`,
        hanzi: cleanHanzi(w.hanzi),
        pinyin: w.pinyin,
        meaningVi: w.meaningVi,
      })),
    },
    {
      id: `l${lessonNum}-m2`,
      title: `Lượt 2: ${title2}`,
      pairs: set2.map((w, i) => ({
        id: `p${i + 6}`,
        hanzi: cleanHanzi(w.hanzi),
        pinyin: w.pinyin,
        meaningVi: w.meaningVi,
      })),
    },
  ];
}

// Author all 15 lessons cleanly (every Chinese token strictly from Lessons 1..N!)
const LESSONS_SPEC = [
  {
    lessonNumber: 1,
    title: 'Bài 1: Chào hỏi & Giao tiếp cơ bản',
    subtitle: 'Lời chào, cảm ơn, xin lỗi và mệnh lệnh trong lớp học',
    matchTitles: ['Chào hỏi & Giao tiếp', 'Động từ lớp học'],
    grammarHighlights: [
      { pattern: '你好 / 老师，您好！', explanation: 'Dùng 你好 (nǐ hǎo) chào thông thường và dùng 您 (nín) khi chào thầy cô, người lớn tuổi.' },
      { pattern: '请 + Động từ (请进、请坐、请听、请读)', explanation: 'Đặt 请 trước động từ để tạo câu mời hoặc đề nghị lịch sự.' },
      { pattern: '谢谢 ↔ 不客气 / 对不起 ↔ 没关系', explanation: 'Hai cặp đối đáp lịch sự cơ bản: cảm ơn đi với đừng khách sáo; xin lỗi đi với không sao đâu.' },
    ],
    sentences: [
      makeSentenceQ('l1-s1', 1, 'Chào thầy/cô giáo một cách kính trọng', '老师 ， [您] 好 ！', [['您', '不', '坐', '进']], 'Thưa thầy/cô, em chào thầy/cô ạ!', 'Dùng 您 (nín) để bày tỏ sự kính trọng.'),
      makeSentenceQ('l1-s2', 1, 'Hoàn chỉnh câu đối đáp cảm ơn (2 chỗ trống)', '[谢谢] 你 ！ —— [不客气] 。', [['谢谢', '对不起', '再见', '请'], ['不客气', '没关系', '你好', '客气']], 'Cảm ơn bạn! — Đừng khách sáo.', '谢谢 luôn đi với lời đáp 不客气.'),
      makeSentenceQ('l1-s3', 1, 'Đáp lại lời xin lỗi (2 chỗ trống)', '[对不起] ！ —— [没关系] 。', [['对不起', '谢谢', '你好', '再见'], ['没关系', '不客气', '老师', '客气']], 'Xin lỗi! — Không sao đâu.', 'Cặp đối đáp chuẩn: 对不起 ↔ 没关系.'),
      makeSentenceQ('l1-s4', 1, 'Hoàn chỉnh câu mời vào và mời ngồi (3 chỗ trống)', '[老师] ， 您 好 ！ 请 [进] ， 请 [坐] ！', [['老师', '再见', '谢谢', '不客气'], ['进', '写', '听', '读'], ['坐', '说', '好', '不']], 'Em chào thầy/cô! Mời vào, mời ngồi!', 'Câu nhiều chỗ trống kết hợp chào hỏi + 请进 + 请坐.'),
      makeSentenceQ('l1-s5', 1, 'Mệnh lệnh lớp học (3 chỗ trống): Xin hãy nghe thầy/cô đọc và viết', '[请] [听] 老师 [读] 。', [['请', '不', '您', '好'], ['听', '坐', '进', '客气'], ['读', '再见', '谢谢', '对不起']], 'Xin hãy nghe thầy/cô giáo đọc.', '请 đứng đầu câu mời, sau đó là động từ 听 và 读.'),
      makeSentenceQ('l1-s6', 1, 'Chào tạm biệt thầy/cô giáo khi tan học', '老师 ， [再见] ！', [['再见', '对不起', '客气', '不']], 'Thưa thầy/cô, tạm biệt ạ!', 'Đặt danh xưng 老师 trước lời chào tạm biệt 再见.'),
    ],
    speakingSentences: [
      makeSpeaking('l1-sp1', '老师 ， 您 好 ！', 'Em chào thầy/cô ạ!', 'Chú ý thanh 3 + thanh 1 ở 老师 (lǎoshī) và thanh 2 ở 您 (nín).'),
      makeSpeaking('l1-sp2', '请 进 ， 请 坐 ！', 'Mời vào, mời ngồi!', 'Bật hơi rõ âm q trong 请 (qǐng).'),
      makeSpeaking('l1-sp3', '谢谢 你 ！ 不客气 。', 'Cảm ơn bạn! Đừng khách sáo.', 'Chú ý biến điệu 不 thành thanh 2 (bú) trước 客气.'),
    ],
    readingPassage: makeReading(
      'Trong lớp học đầu tiên (Hội thoại Bài 1)',
      'dialogue',
      [
        ['老师', '你们 好 ！ 请 进 ， 请 坐 ！', 'Chào các em! Mời vào, mời ngồi!'],
        ['学生', '老师 ， 您 好 ！ 谢谢 老师 ！', 'Em chào thầy/cô ạ! Cảm ơn thầy/cô!'],
        ['老师', '不客气 。 请 听 ， 请 读 ， 请 写 。', 'Đừng khách sáo. Xin hãy nghe, hãy đọc, hãy viết.'],
        ['学生', '对不起 ， 老师 。', 'Em xin lỗi thầy/cô.'],
        ['老师', '没关系 。 再见 ！', 'Không sao đâu. Tạm biệt!'],
      ],
      [
        { id: 'l1-r1', question: 'Thầy/cô giáo mời học sinh làm gì đầu tiên?', options: ['Mời vào và mời ngồi (请进，请坐)', 'Mời viết bài ngay', 'Nói lời tạm biệt', 'Nói lời xin lỗi'], answer: 'Mời vào và mời ngồi (请进，请坐)', explanation: 'Ở dòng 1, thầy/cô nói: 你们好！请进，请坐！' },
        { id: 'l1-r2', question: 'Thầy/cô đã yêu cầu học sinh thực hiện 3 hoạt động nào?', options: ['Nghe, đọc và viết (听、读、写)', 'Ngồi, vào và nói', 'Cảm ơn, xin lỗi và tạm biệt', 'Chỉ nghe và ngồi'], answer: 'Nghe, đọc và viết (听、读、写)', explanation: 'Ở dòng 3: 请听，请读，请写。' },
        { id: 'l1-r3', question: 'Khi học sinh nói "对不起", thầy/cô đáp lại thế nào?', options: ['没关系 (Không sao đâu)', '不客气 (Đừng khách sáo)', '请坐 (Mời ngồi)', '你好 (Xin chào)'], answer: '没关系 (Không sao đâu)', explanation: 'Đối đáp chuẩn sau lời xin lỗi 对不起 là 没关系.' },
      ]
    ),
  },
  {
    lessonNumber: 2,
    title: 'Bài 2: Gia đình & Trạng thái',
    subtitle: 'Thành viên gia đình, câu hỏi với 吗 / 呢 và phó từ 很, 也, 都',
    matchTitles: ['Thành viên gia đình', 'Trạng thái & Phó từ'],
    grammarHighlights: [
      { pattern: 'Chủ ngữ + 很 / 不 + Tính từ', explanation: 'Câu vị ngữ tính từ khẳng định thường đi với 很 (rất); phủ định dùng 不.' },
      { pattern: 'Câu hỏi với 吗 và 呢', explanation: '吗 đặt cuối câu hỏi Có... không?; 呢 dùng hỏi ngược lại (Còn... thì sao?).' },
      { pattern: 'Phó từ 也 (cũng) và 都 (đều)', explanation: '也 và 都 đứng trước động từ/tính từ. Khi dùng chung: 也 đứng trước 都.' },
    ],
    sentences: [
      makeSentenceQ('l2-s1', 2, 'Bố và mẹ đều rất khỏe (3 chỗ trống)', '[爸爸] 、 妈妈 [都] 很 [好] 。', [['爸爸', '哥哥', '弟弟', '妹妹'], ['都', '吗', '呢', '不'], ['好', '饿', '渴', '累']], 'Bố và mẹ đều rất khỏe.', 'Chủ ngữ số nhiều 爸爸、妈妈 kết hợp với phó từ 都 (đều).'),
      makeSentenceQ('l2-s2', 2, 'Đặt câu hỏi: Bạn có bận không?', '你 忙 [吗] ？', [['吗', '呢', '都', '也']], 'Bạn có bận không?', 'Thêm 吗 cuối câu trần thuật để tạo câu hỏi nghi vấn.'),
      makeSentenceQ('l2-s3', 2, 'Tôi rất mệt, còn bạn thì sao? (2 chỗ trống)', '我 [很] 累 ， 你 [呢] ？', [['很', '不', '吗', '呢'], ['呢', '吗', '都', '也']], 'Tôi rất mệt, còn bạn thì sao?', '你呢？ dùng để hỏi ngược lại ngắn gọn.'),
      makeSentenceQ('l2-s4', 2, 'Anh trai rất đói, em trai cũng rất đói (3 chỗ trống)', '哥哥 很 [饿] ， [弟弟] [也] 很 饿 。', [['饿', '渴', '忙', '累'], ['弟弟', '姐姐', '妈妈', '爱人'], ['也', '吗', '呢', '不']], 'Anh trai rất đói, em trai cũng rất đói.', 'Phó từ 也 (cũng) đứng sau chủ ngữ 弟弟 và trước 很饿.'),
      makeSentenceQ('l2-s5', 2, 'Chị gái không đói, chị ấy rất khát (2 chỗ trống)', '姐姐 [不] 饿 ， 她 很 [渴] 。', [['不', '都', '也', '吗'], ['渴', '忙', '累', '好']], 'Chị gái không đói, chị ấy rất khát.', '不 phủ định tính từ 饿; 渴 nghĩa là khát.'),
      makeSentenceQ('l2-s6', 2, 'Hỏi thăm vợ/chồng của thầy/cô giáo (2 chỗ trống)', '老师 ， 你 [爱人] 好 [吗] ？', [['爱人', '妹妹', '哥哥', '弟弟'], ['吗', '呢', '都', '也']], 'Thưa thầy/cô, vợ/chồng thầy/cô có khỏe không?', '爱人 chỉ người bạn đời (vợ/chồng).'),
    ],
    speakingSentences: [
      makeSpeaking('l2-sp1', '爸爸 、 妈妈 都 很 好 。', 'Bố và mẹ đều rất khỏe.', 'Đọc thanh nhẹ âm tiết thứ hai ở 爸爸 (bàba) và 妈妈 (māma).'),
      makeSpeaking('l2-sp2', '我 很 忙 ， 你 呢 ？', 'Tôi rất bận, còn bạn thì sao?', 'Biến điệu 2 thanh 3 liên tiếp: 我很 đọc thành wó hěn.'),
      makeSpeaking('l2-sp3', '哥哥 很 饿 ， 弟弟 也 很 饿 。', 'Anh trai rất đói, em trai cũng rất đói.', 'Nhấn nhẹ phó từ 也 (yě).'),
    ],
    readingPassage: makeReading(
      'Hỏi thăm gia đình (Hội thoại Bài 2)',
      'dialogue',
      [
        ['A', '你好 ！ 你 忙 吗 ？', 'Xin chào! Bạn có bận không?'],
        ['B', '我 很 忙 ， 也 很 累 。 你 呢 ？', 'Tôi rất bận, cũng rất mệt. Còn bạn thì sao?'],
        ['A', '我 不 忙 。 爸爸 、 妈妈 都 好 吗 ？', 'Tôi không bận. Bố mẹ đều khỏe chứ?'],
        ['B', '他们 都 很 好 ， 谢谢 ！', 'Họ đều rất khỏe, cảm ơn!'],
        ['A', '妹妹 饿 吗 ？', 'Em gái có đói không?'],
        ['B', '她 不 饿 ， 她 很 渴 。', 'Em ấy không đói, em ấy rất khát.'],
      ],
      [
        { id: 'l2-r1', question: 'Trạng thái của người B hiện tại như thế nào?', options: ['Rất bận và rất mệt', 'Không bận và không mệt', 'Rất đói', 'Rất khát'], answer: 'Rất bận và rất mệt', explanation: 'B nói: 我很忙，也很累。' },
        { id: 'l2-r2', question: 'Bố mẹ của B dạo này ra sao?', options: ['Cả hai đều rất khỏe', 'Chỉ có bố khỏe', 'Cả hai đều rất mệt', 'Cả hai đều rất bận'], answer: 'Cả hai đều rất khỏe', explanation: 'B trả lời: 他们都很好。' },
        { id: 'l2-r3', question: 'Em gái cảm thấy thế nào?', options: ['Không đói nhưng rất khát', 'Rất đói và rất khát', 'Rất mệt', 'Không khát'], answer: 'Không đói nhưng rất khát', explanation: 'Câu cuối: 她不饿，她很渴。' },
      ]
    ),
  },
  {
    lessonNumber: 3,
    title: 'Bài 3: Ăn uống & Đồ dùng học tập',
    subtitle: 'Đồ ăn, thức uống, mua sắm cơ bản và câu hỏi với 什么',
    matchTitles: ['Món ăn & Đồ uống', 'Đồ dùng học tập'],
    grammarHighlights: [
      { pattern: 'Động từ + 什么 (吃什么、喝什么、买什么)', explanation: '什么 đứng ngay sau động từ làm tân ngữ; không thêm 吗 ở cuối câu.' },
      { pattern: 'Phân biệt 吃 (ăn) và 喝 (uống)', explanation: '吃 đi với đồ ăn (米饭、包子、饺子、面包、面条); 喝 đi với đồ uống (茶、咖啡、牛奶、啤酒、矿泉水).' },
      { pattern: 'Đồ dùng học tập: 书、词典、本子、笔、书包', explanation: 'Kết hợp với 买 (mua) để nói về mua sắm sách vở.' },
    ],
    sentences: [
      makeSentenceQ('l3-s1', 3, 'Hỏi bạn ăn món gì (2 chỗ trống)', '你 [吃] [什么] ？ —— 我 吃 饺子 。', [['吃', '喝', '买', '读'], ['什么', '吗', '呢', '都']], 'Bạn ăn gì? — Tôi ăn bánh chẻo.', 'Câu hỏi dùng đại từ nghi vấn 什么 sau động từ 吃.'),
      makeSentenceQ('l3-s2', 3, 'Tôi rất khát, tôi uống nước khoáng (2 chỗ trống)', '我 很 渴 ， 我 [喝] [矿泉水] 。', [['喝', '吃', '买', '写'], ['矿泉水', '米饭', '面包', '包子']], 'Tôi rất khát, tôi uống nước khoáng.', '矿泉水 là đồ uống nên đi cùng động từ 喝.'),
      makeSentenceQ('l3-s3', 3, 'Tôi đói, tôi ăn bánh bao, em trai uống sữa bò (3 chỗ trống)', '我 [饿] ， 我 [吃] 包子 ， 弟弟 [喝] 牛奶 。', [['饿', '渴', '累', '忙'], ['吃', '喝', '买', '读'], ['喝', '吃', '写', '听']], 'Tôi đói, tôi ăn bánh bao, em trai uống sữa bò.', 'Phân biệt rõ 吃 (ăn bánh bao) và 喝 (uống sữa bò).'),
      makeSentenceQ('l3-s4', 3, 'Hỏi anh trai mua đồ gì (2 chỗ trống)', '哥哥 [买] [什么] ？ —— 他 买 词典 。', [['买', '吃', '喝', '坐'], ['什么', '吗', '呢', '也']], 'Anh trai mua gì? — Anh ấy mua từ điển.', '买什么？ (Mua cái gì?).'),
      makeSentenceQ('l3-s5', 3, 'Em gái mua bút, vở, cặp sách và sách (3 chỗ trống)', '妹妹 买 [笔] 、 本子 、 [书包] ， 也 买 [书] 。', [['笔', '茶', '啤酒', '米饭'], ['书包', '饺子', '面条', '牛奶'], ['书', '咖啡', '包子', '面包']], 'Em gái mua bút, vở, cặp sách, và cũng mua sách.', 'Tất cả đều thuộc nhóm đồ dùng học tập trong Bài 3.'),
      makeSentenceQ('l3-s6', 3, 'Bố uống trà, mẹ uống cà phê', '爸爸 喝 茶 ， 妈妈 [喝] 咖啡 。', [['喝', '吃', '买', '读']], 'Bố uống trà, mẹ uống cà phê.', '咖啡 đi với động từ 喝.'),
    ],
    speakingSentences: [
      makeSpeaking('l3-sp1', '你 吃 什么 ？ 我 吃 饺子 。', 'Bạn ăn gì? Tôi ăn bánh chẻo.', 'Chú ý âm uốn lưỡi ch trong 吃 (chī).'),
      makeSpeaking('l3-sp2', '我 很 渴 ， 我 喝 矿泉水 。', 'Tôi rất khát, tôi uống nước khoáng.', 'Đọc liền mạch 3 âm tiết 矿泉水 (kuàngquánshuǐ).'),
      makeSpeaking('l3-sp3', '哥哥 买 词典 ， 妹妹 买 书包 。', 'Anh trai mua từ điển, em gái mua cặp sách.', 'Phân biệt âm đầu c bật hơi trong 词典 (cídiǎn).'),
    ],
    readingPassage: makeReading(
      'Bữa ăn gia đình & Mua sách vở (Đoạn văn Bài 3)',
      'narrative',
      [
        ['', '爸爸 、 妈妈 、 哥哥 、 妹妹 都 很 饿 。', 'Bố, mẹ, anh trai và em gái đều rất đói.'],
        ['', '爸爸 吃 米饭 ， 喝 茶 。 妈妈 吃 面条 ， 喝 咖啡 。', 'Bố ăn cơm, uống trà. Mẹ ăn mì sợi, uống cà phê.'],
        ['', '哥哥 吃 饺子 ， 喝 啤酒 。 妹妹 吃 面包 ， 喝 牛奶 。', 'Anh trai ăn bánh chẻo, uống bia. Em gái ăn bánh mì, uống sữa bò.'],
        ['', '我 不 饿 ， 我 买 书 、 词典 、 本子 、 笔 。', 'Tôi không đói, tôi mua sách, từ điển, vở và bút.'],
      ],
      [
        { id: 'l3-r1', question: 'Mẹ ăn và uống những gì?', options: ['Ăn mì sợi, uống cà phê', 'Ăn cơm, uống trà', 'Ăn bánh chẻo, uống bia', 'Ăn bánh mì, uống sữa bò'], answer: 'Ăn mì sợi, uống cà phê', explanation: 'Câu 2: 妈妈吃面条，喝咖啡。' },
        { id: 'l3-r2', question: 'Ai ăn bánh chẻo và uống bia?', options: ['Anh trai (哥哥)', 'Bố (爸爸)', 'Em gái (妹妹)', 'Tôi (我)'], answer: 'Anh trai (哥哥)', explanation: 'Câu 3: 哥哥吃饺子，喝啤酒。' },
        { id: 'l3-r3', question: 'Nhân vật "Tôi" (我) làm gì?', options: ['Mua sách, từ điển, vở và bút', 'Ăn bánh bao và uống nước khoáng', 'Ăn cơm và uống trà', 'Đi gặp thầy giáo'], answer: 'Mua sách, từ điển, vở và bút', explanation: 'Câu cuối: 我不饿，我买书、词典、本子、笔。' },
      ]
    ),
  },
  {
    lessonNumber: 4,
    title: 'Bài 4: Số đếm, Lượng từ & Tiền tệ',
    subtitle: 'Số từ 1–100, lượng từ 个/本/杯/瓶, hỏi giá tiền và đổi tiền',
    matchTitles: ['Lượng từ & Tiền tệ', 'Số đếm cơ bản'],
    grammarHighlights: [
      { pattern: 'Phân biệt 两 (liǎng) và 二 (èr)', explanation: 'Dùng 两 trước lượng từ (两本书、两杯茶); dùng 二 khi đọc số đếm, số ghép (十二、二十).' },
      { pattern: 'Số từ + Lượng từ + Danh từ', explanation: '本 (sách, từ điển), 杯 (cốc cà phê/trà), 瓶 (chai nước/bia), 个 (bánh bao, bánh mì).' },
      { pattern: '多少钱？ & 块 (元) / 毛 (角) / 分', explanation: 'Khẩu ngữ dùng 块 (tệ) và 毛 (hào); văn viết dùng 元 và 角.' },
    ],
    sentences: [
      makeSentenceQ('l4-s1', 4, 'Hỏi giá từ điển: Bao nhiêu tiền? — 50 tệ (2 chỗ trống)', '词典 [多少] [钱] ？ —— 五 十 块 。', [['多少', '什么', '吗', '呢'], ['钱', '美元', '本', '杯']], 'Từ điển bao nhiêu tiền? — Năm mươi tệ.', '多少钱？ là mẫu câu chuẩn hỏi giá tiền.'),
      makeSentenceQ('l4-s2', 4, 'Tôi muốn mua hai quyển từ điển (3 chỗ trống)', '我 [要] 买 [两] [本] 词典 。', [['要', '换', '喝', '吃'], ['两', '二', '十', '百'], ['本', '杯', '瓶', '块']], 'Tôi muốn mua hai quyển từ điển.', 'Trước lượng từ 本 bắt buộc dùng 两, không dùng 二.'),
      makeSentenceQ('l4-s3', 4, 'Ba cốc cà phê, một chai nước khoáng (3 chỗ trống)', '我 要 三 [杯] 咖啡 ， 一 [瓶] [矿泉水] 。', [['杯', '本', '个', '毛'], ['瓶', '本', '块', '分'], ['矿泉水', '包子', '书包', '词典']], 'Tôi muốn ba cốc cà phê, một chai nước khoáng.', 'Cà phê dùng 杯 (cốc); nước khoáng đóng chai dùng 瓶 (chai).'),
      makeSentenceQ('l4-s4', 4, 'Anh trai mua bốn cái bánh bao, hai cái bánh mì (2 chỗ trống)', '哥哥 要 买 四 [个] 包子 、 [两] 个 面包 。', [['个', '本', '瓶', '杯'], ['两', '二', '百', '十']], 'Anh trai muốn mua bốn cái bánh bao, hai cái bánh mì.', 'Bánh bao và bánh mì đều dùng lượng từ 个.'),
      makeSentenceQ('l4-s5', 4, 'Thầy/cô giáo muốn đổi một trăm đô la Mỹ (2 chỗ trống)', '老师 要 [换] 一 [百] 美元 。', [['换', '吃', '喝', '读'], ['百', '个', '本', '杯']], 'Thầy/cô giáo muốn đổi một trăm đô la Mỹ.', '换美元 nghĩa là đổi đô la Mỹ.'),
      makeSentenceQ('l4-s6', 4, 'Một chai bia giá sáu tệ năm hào', '一 瓶 啤酒 六 块 五 [毛] 。', [['毛', '本', '杯', '个']], 'Một chai bia giá sáu tệ năm hào.', 'Đơn vị liền sau 块 trong khẩu ngữ là 毛.'),
    ],
    speakingSentences: [
      makeSpeaking('l4-sp1', '词典 多少 钱 ？ 五 十 块 。', 'Từ điển bao nhiêu tiền? Năm mươi tệ.', 'Đọc thanh nhẹ âm 少 trong 多少 (duōshao).'),
      makeSpeaking('l4-sp2', '我 要 买 两 本 词典 。', 'Tôi muốn mua hai quyển từ điển.', 'Phát âm rõ 两 (liǎng) trước 本 (běn).'),
      makeSpeaking('l4-sp3', '我 要 三 杯 咖啡 ， 一 瓶 矿泉水 。', 'Tôi muốn ba cốc cà phê, một chai nước khoáng.', 'Chú ý biến điệu 一 trước thanh 2: 一瓶 đọc yì píng.'),
    ],
    readingPassage: makeReading(
      'Mua đồ uống và đổi tiền (Hội thoại Bài 4)',
      'dialogue',
      [
        ['A', '你好 ！ 你 要 买 什么 ？', 'Xin chào! Bạn muốn mua gì?'],
        ['B', '我 要 两 杯 茶 ， 三 瓶 牛奶 ， 四 个 包子 。', 'Tôi muốn hai cốc trà, ba chai sữa bò, bốn cái bánh bao.'],
        ['A', '好 。 两 杯 茶 八 块 ， 三 瓶 牛奶 九 块 ， 四 个 包子 六 块 五 毛 。', 'Được. Hai cốc trà 8 tệ, ba chai sữa 9 tệ, bốn cái bánh bao 6 tệ 5 hào.'],
        ['B', '我 也 要 换 一 百 美元 。', 'Tôi cũng muốn đổi một trăm đô la Mỹ.'],
        ['A', '好 ， 谢谢 ！', 'Được ạ, cảm ơn!'],
      ],
      [
        { id: 'l4-r1', question: 'Người B đã mua bao nhiêu chai sữa bò?', options: ['3 chai (三瓶)', '2 chai (两瓶)', '4 chai (四瓶)', '8 chai (八瓶)'], answer: '3 chai (三瓶)', explanation: 'B nói: 我要两杯茶，三瓶牛奶，四个包子。' },
        { id: 'l4-r2', question: 'Bốn cái bánh bao có giá bao nhiêu?', options: ['6 tệ 5 hào (六块五毛)', '8 tệ (八块)', '9 tệ (九块)', '100 đô la Mỹ'], answer: '6 tệ 5 hào (六块五毛)', explanation: 'A báo giá: 四个包子六块五毛。' },
        { id: 'l4-r3', question: 'Ngoài mua đồ ăn uống, B còn muốn làm gì?', options: ['Đổi 100 đô la Mỹ', 'Mua hai quyển từ điển', 'Mua một chai bia', 'Hỏi thăm thầy giáo'], answer: 'Đổi 100 đô la Mỹ', explanation: 'Câu 4: 我也要换一百美元。' },
      ]
    ),
  },
  {
    lessonNumber: 5,
    title: 'Bài 5: Địa điểm & Hỏi đường',
    subtitle: 'Hỏi vị trí với 在哪儿, địa điểm trong trường học và đời sống',
    matchTitles: ['Địa điểm trường học', 'Địa điểm công cộng'],
    grammarHighlights: [
      { pattern: '请问，[Địa điểm] 在哪儿？', explanation: 'Dùng 请问 mở đầu lịch sự, theo sau là địa điểm + 在哪儿 (ở đâu).' },
      { pattern: '就 + 在那儿 (Ở ngay đằng kia)', explanation: 'Phó từ 就 nhấn mạnh địa điểm nằm ngay tại vị trí chỉ định.' },
      { pattern: 'Chủ ngữ + 去 + Địa điểm + Động từ', explanation: 'Câu liên động chỉ mục đích đi tới nơi nào để làm gì (我去银行换美元).' },
    ],
    sentences: [
      makeSentenceQ('l5-s1', 5, 'Xin hỏi, ký túc xá lưu học sinh ở đâu? (3 chỗ trống)', '[请问] ， 留学生 [宿舍] [在] 哪儿 ？', [['请问', '谢谢', '再见', '不客气'], ['宿舍', '银行', '医院', '邮局'], ['在', '去', '买', '喝']], 'Xin hỏi, ký túc xá lưu học sinh ở đâu ạ?', 'Mẫu câu hỏi đường chuẩn: 请问 + địa điểm + 在哪儿？'),
      makeSentenceQ('l5-s2', 5, 'Thư viện ở ngay đằng kia (2 chỗ trống)', '图书馆 [就] 在 [那儿] 。', [['就', '都', '吗', '呢'], ['那儿', '哪儿', '号', '楼']], 'Thư viện ở ngay đằng kia.', 'Phân biệt 那儿 (nàr - ở kia) và 哪儿 (nǎr - ở đâu).'),
      makeSentenceQ('l5-s3', 5, 'Tôi đi ngân hàng đổi đô la Mỹ (3 chỗ trống)', '我 [去] [银行] [换] 美元 。', [['去', '在', '坐', '听'], ['银行', '食堂', '医院', '宿舍'], ['换', '吃', '喝', '写']], 'Tôi đi ngân hàng đổi đô la Mỹ.', 'Câu liên động: 去 + địa điểm + hành động.'),
      makeSentenceQ('l5-s4', 5, 'Xin lỗi, tôi không biết văn phòng ở đâu (2 chỗ trống)', '对不起 ， 我 不 [知道] [办公室] 在 哪儿 。', [['知道', '请问', '谢谢', '再见'], ['办公室', '矿泉水', '词典', '包子']], 'Xin lỗi, tôi không biết văn phòng ở đâu.', '不知道 nghĩa là không biết.'),
      makeSentenceQ('l5-s5', 5, 'Tôi đi hiệu sách mua sách, chị gái đi cửa hàng mua sữa bò (2 chỗ trống)', '我 去 [书店] 买 书 ， 姐姐 去 [商店] 买 牛奶 。', [['书店', '医院', '银行', '邮局'], ['商店', '食堂', '宿舍', '办公室']], 'Tôi đi hiệu sách mua sách, chị gái đi cửa hàng mua sữa bò.', '书店 (hiệu sách) và 商店 (cửa hàng).'),
      makeSentenceQ('l5-s6', 5, 'Ký túc xá lưu học sinh ở tòa nhà số 5 (2 chỗ trống)', '留学生 宿舍 在 五 [号] [楼] 。', [['号', '块', '本', '杯'], ['楼', '钱', '茶', '笔']], 'Ký túc xá lưu học sinh ở tòa nhà số 5.', '五号楼 nghĩa là tòa nhà số 5.'),
    ],
    speakingSentences: [
      makeSpeaking('l5-sp1', '请问 ， 留学生 宿舍 在 哪儿 ？', 'Xin hỏi, ký túc xá lưu học sinh ở đâu?', 'Uốn lưỡi âm cuốn lưỡi 儿 ở 哪儿 (nǎr).'),
      makeSpeaking('l5-sp2', '图书馆 就 在 那儿 。', 'Thư viện ở ngay đằng kia.', 'Phân biệt thanh 4 của 那儿 (nàr) với thanh 3 của 哪儿 (nǎr).'),
      makeSpeaking('l5-sp3', '我 去 银行 换 美元 。', 'Tôi đi ngân hàng đổi đô la Mỹ.', 'Đọc liền mạch câu liên động không ngắt quá lâu sau 银行.'),
    ],
    readingPassage: makeReading(
      'Hỏi đường trong khuôn viên trường (Hội thoại Bài 5)',
      'dialogue',
      [
        ['A', '请问 ， 图书馆 在 哪儿 ？', 'Xin hỏi, thư viện ở đâu ạ?'],
        ['B', '图书馆 就 在 那儿 ， 五 号 楼 。', 'Thư viện ở ngay đằng kia, tòa nhà số 5.'],
        ['A', '食堂 也 在 那儿 吗 ？', 'Nhà ăn cũng ở đằng kia phải không?'],
        ['B', '对不起 ， 我 不 知道 食堂 在 哪儿 。', 'Xin lỗi, tôi không biết nhà ăn ở đâu.'],
        ['A', '没关系 ， 谢谢 你 ！ 我 先 去 书店 买 书 ， 去 银行 换 钱 。'.replace('先 ', ''), 'Không sao đâu, cảm ơn bạn! Tôi đi hiệu sách mua sách, đi ngân hàng đổi tiền.'],
      ],
      [
        { id: 'l5-r1', question: 'Thư viện nằm ở tòa nhà nào?', options: ['Tòa nhà số 5 (五号楼)', 'Tòa nhà số 3', 'Trong hiệu sách', 'Trong ngân hàng'], answer: 'Tòa nhà số 5 (五号楼)', explanation: 'B chỉ đường: 图书馆就在那儿，五号楼。' },
        { id: 'l5-r2', question: 'Người B có biết nhà ăn (食堂) ở đâu không?', options: ['Không biết (不知道)', 'Biết, ở ngay tòa nhà số 5', 'Ở cạnh bưu điện', 'Ở trong ký túc xá'], answer: 'Không biết (不知道)', explanation: 'B nói: 对不起，我不知道食堂在哪儿。' },
        { id: 'l5-r3', question: 'Người A dự định đi hai nơi nào tiếp theo?', options: ['Hiệu sách và ngân hàng', 'Bệnh viện và bưu điện', 'Văn phòng và ký túc xá', 'Cửa hàng và nhà ăn'], answer: 'Hiệu sách và ngân hàng', explanation: 'Câu cuối: 我去书店买书，去银行换钱。' },
      ]
    ),
  },
  {
    lessonNumber: 6,
    title: 'Bài 6: Giới thiệu & Làm quen',
    subtitle: 'Giới thiệu bản thân với 是, trợ từ kết cấu 的 và tính từ miêu tả',
    matchTitles: ['Giới thiệu & Học tập', 'Tính từ miêu tả'],
    grammarHighlights: [
      { pattern: 'Chủ ngữ + 是 / 不是 + Danh từ', explanation: 'Dùng 是 (là) nối chủ ngữ với danh từ; phủ định dùng 不是.' },
      { pattern: 'Trợ từ kết cấu 的 (我的朋友、新的汉语书)', explanation: 'Đặt 的 giữa định ngữ và trung tâm ngữ để chỉ sở hữu hoặc tính chất.' },
      { pattern: 'Tính từ + 极了 (高兴极了、漂亮极了)', explanation: 'Cấu trúc bổ ngữ mức độ diễn tả "vô cùng..., cực kỳ...".' },
    ],
    sentences: [
      makeSentenceQ('l6-s1', 6, 'Giới thiệu bạn học mới (3 chỗ trống)', '[这] [是] 我们 班 的 [新] 同学 。', [['这', '那', '哪儿', '什么'], ['是', '在', '去', '买'], ['新', '厚', '渴', '饿']], 'Đây là bạn học mới của lớp chúng tôi.', 'Mẫu câu giới thiệu: 这是 + định ngữ + danh từ.'),
      makeSentenceQ('l6-s2', 6, 'Rất vui được quen biết bạn (2 chỗ trống)', '[认识] 你 我 很 [高兴] ！', [['认识', '介绍', '学习', '看'], ['高兴', '厚', '忙', '渴']], 'Quen biết bạn tôi rất vui!', '认识 bạn + 我很高兴 là câu xã giao quen thuộc.'),
      makeSentenceQ('l6-s3', 6, 'Để tôi giới thiệu một chút (3 chỗ trống)', '我 来 [介绍] [一下儿] ， 这 是 我 的 [朋友] 。', [['介绍', '学习', '认识', '看'], ['一下儿', '极了', '什么', '多少'], ['朋友', '教室', '词典', '汉语']], 'Để tôi giới thiệu một chút, đây là bạn của tôi.', 'Động từ + 一下儿 làm ngữ khí nhẹ nhàng, tự nhiên.'),
      makeSentenceQ('l6-s4', 6, 'Con gái cô ấy vừa xinh đẹp vừa thông minh (2 chỗ trống)', '她 的 [女儿] 很 [漂亮] ， 也 很 聪明 。', [['女儿', '教室', '班', '书'], ['漂亮', '厚', '帅', '大']], 'Con gái cô ấy rất xinh đẹp, cũng rất thông minh.', '漂亮 dùng khen vẻ đẹp nữ tính; 聪明 là thông minh.'),
      makeSentenceQ('l6-s5', 6, 'Chúng tôi học tiếng Hán ở phòng học lớn (2 chỗ trống)', '我们 在 大 [教室] [学习] 汉语 。', [['教室', '女儿', '朋友', '人'], ['学习', '介绍', '认识', '坐']], 'Chúng tôi học tiếng Hán ở phòng học lớn.', '学习汉语: học tiếng Hán.'),
      makeSentenceQ('l6-s6', 6, 'Quyển sách tiếng Hán kia vô cùng dày (2 chỗ trống)', '[那] 本 汉语 书 厚 [极了] 。', [['那', '这', '我', '你'], ['极了', '一下儿', '吗', '呢']], 'Quyển sách tiếng Hán kia dày vô cùng.', 'Tính từ + 极了 biểu thị mức độ rất cao.'),
    ],
    speakingSentences: [
      makeSpeaking('l6-sp1', '我 来 介绍 一下儿 ， 这 是 我们 班 的 新 同学 。', 'Để tôi giới thiệu một chút, đây là bạn học mới của lớp chúng tôi.', 'Đọc cuốn lưỡi nhẹ 一下儿 (yíxiàr).'),
      makeSpeaking('l6-sp2', '认识 你 我 高兴 极了 ！', 'Quen biết bạn tôi vui vô cùng!', 'Đọc thanh nhẹ ở 识 trong 认识 (rènshi).'),
      makeSpeaking('l6-sp3', '我们 都 是 留学生 ， 我们 学习 汉语 。', 'Chúng tôi đều là lưu học sinh, chúng tôi học tiếng Hán.', 'Nhấn rõ 汉语 (Hànyǔ) với thanh 4 + thanh 3.'),
    ],
    readingPassage: makeReading(
      'Làm quen bạn học mới (Hội thoại Bài 6)',
      'dialogue',
      [
        ['A', '老师 ， 我 来 介绍 一下儿 。 这 是 我 的 新 朋友 ， 他 也 是 我们 班 的 留学生 。', 'Thưa thầy/cô, em xin giới thiệu một chút. Đây là bạn mới của em, cậu ấy cũng là lưu học sinh lớp mình.'],
        ['B', '老师 ， 您 好 ！ 认识 您 我 很 高兴 ！', 'Em chào thầy/cô ạ! Em rất vui được quen biết thầy/cô!'],
        ['老师', '你好 ！ 你们 都 在 大 教室 学习 汉语 。 这 是 你们 的 新 汉语 书 。', 'Chào em! Các em đều học tiếng Hán ở phòng học lớn. Đây là sách tiếng Hán mới của các em.'],
        ['B', '谢谢 老师 ！ 这 本 书 漂亮 极了 ！', 'Cảm ơn thầy/cô! Quyển sách này đẹp vô cùng!'],
      ],
      [
        { id: 'l6-r1', question: 'Người B có quan hệ thế nào với người A?', options: ['Là bạn mới và bạn cùng lớp', 'Là anh trai của A', 'Là thầy giáo của A', 'Là em gái của A'], answer: 'Là bạn mới và bạn cùng lớp', explanation: 'A giới thiệu: 这是我的新朋友，他也是我们班的留学生。' },
        { id: 'l6-r2', question: 'Họ học tiếng Hán ở đâu?', options: ['Ở phòng học lớn (大教室)', 'Ở thư viện', 'Ở ký túc xá', 'Ở hiệu sách'], answer: 'Ở phòng học lớn (大教室)', explanation: 'Thầy/cô nói: 你们都在大教室学习汉语。' },
        { id: 'l6-r3', question: 'Người B nhận xét quyển sách tiếng Hán mới thế nào?', options: ['Vô cùng đẹp (漂亮极了)', 'Rất dày', 'Rất nhỏ', 'Không đẹp'], answer: 'Vô cùng đẹp (漂亮极了)', explanation: 'Câu cuối: 这本书漂亮极了！' },
      ]
    ),
  },
  {
    lessonNumber: 7,
    title: 'Bài 7: Trường học & Sức khỏe',
    subtitle: 'Hỏi thăm với 怎么样, sở hữu 有 / 没有 và khoảng cách với 离',
    matchTitles: ['Trường học & Đồ vật', 'Phó từ & Miêu tả'],
    grammarHighlights: [
      { pattern: 'A 离 B 很近 / 很远', explanation: 'Giới từ 离 diễn tả khoảng cách giữa hai địa điểm (A cách B gần hay xa).' },
      { pattern: '有 (có) ↔ 没有 (không có)', explanation: 'Phủ định của 有 luôn dùng 没 (没有), tuyệt đối không dùng 不有.' },
      { pattern: 'Phó từ mức độ: 比较、挺、非常、太', explanation: 'Tăng dần sắc thái: 比较 (khá) → 挺 (rất/khá là) → 非常 (vô cùng) → 太 (quá).' },
    ],
    sentences: [
      makeSentenceQ('l7-s1', 7, 'Hỏi thăm sức khỏe gần đây (2 chỗ trống)', '[最近] 你 身体 [怎么样] ？', [['最近', '学校', '成绩', '同屋'], ['怎么样', '什么', '多少', '哪儿']], 'Gần đây sức khỏe bạn thế nào?', '怎么样 đặt cuối câu hỏi tình hình, trạng thái.'),
      makeSentenceQ('l7-s2', 7, 'Ký túc xá cách trường học rất gần (3 chỗ trống)', '宿舍 [离] [学校] 非常 [近] 。', [['离', '在', '去', '有'], ['学校', '头发', '眼睛', '成绩'], ['近', '长', '高', '多']], 'Ký túc xá cách trường học vô cùng gần.', 'Cấu trúc khoảng cách: A 离 B + mức độ + 近/远.'),
      makeSentenceQ('l7-s3', 7, 'Trong ký túc xá có điều hòa, không có ti vi (3 chỗ trống)', '宿舍 [里] [有] 空调 ， [没有] 电视 。', [['里', '离', '太', '挺'], ['有', '是', '在', '去'], ['没有', '不', '很', '都']], 'Trong ký túc xá có điều hòa, không có ti vi.', 'Phủ định của 有 là 没有.'),
      makeSentenceQ('l7-s4', 7, 'Bạn cùng phòng vóc dáng cao, tóc dài (2 chỗ trống)', '我 的 [同屋] 个子 挺 高 ， [头发] 比较 长 。', [['同屋', '空调', '电视', '学校'], ['头发', '成绩', '身体', '宿舍']], 'Bạn cùng phòng tôi dáng khá cao, tóc tương đối dài.', '同屋 (bạn cùng phòng), 头发 (tóc).'),
      makeSentenceQ('l7-s5', 7, 'Cậu ấy học rất chăm chỉ, thành tích khá tốt (2 chỗ trống)', '他 学习 非常 [努力] ， [成绩] 不错 。', [['努力', '远', '长', '高'], ['成绩', '眼睛', '空调', '电视']], 'Cậu ấy học vô cùng chăm chỉ, thành tích không tệ.', '不错 mang nghĩa khen ngợi "khá tốt, không tệ".'),
      makeSentenceQ('l7-s6', 7, 'Học sinh trường tôi rất nhiều', '我们 学校 的 学生 很 [多] 。', [['多', '远', '长', '高']], 'Học sinh trường chúng tôi rất nhiều.', '多 biểu thị số lượng lớn.'),
    ],
    speakingSentences: [
      makeSpeaking('l7-sp1', '最近 你 身体 怎么样 ？ 挺 好 的 。', 'Gần đây sức khỏe bạn thế nào? Khá tốt.', 'Đọc tự nhiên 怎么样 (zěnmeyàng).'),
      makeSpeaking('l7-sp2', '宿舍 离 学校 很 近 ， 宿舍 里 有 空调 。', 'Ký túc xá cách trường rất gần, trong ký túc xá có điều hòa.', 'Phân biệt âm l trong 离 (lí) và 里 (li).'),
      makeSpeaking('l7-sp3', '她 学习 非常 努力 ， 成绩 很 不错 。', 'Cô ấy học vô cùng chăm chỉ, thành tích rất tốt.', 'Chú ý biến điệu 不错 (búcuò).'),
    ],
    readingPassage: makeReading(
      'Bạn cùng phòng của tôi (Đoạn văn Bài 7)',
      'narrative',
      [
        ['', '我们 的 宿舍 离 学校 很 近 。 宿舍 里 有 空调 ， 没有 电视 。', 'Ký túc xá của chúng tôi cách trường rất gần. Trong ký túc xá có điều hòa, không có ti vi.'],
        ['', '我 的 同屋 是 新 留学生 。 他 个子 非常 高 ， 眼睛 很 大 。', 'Bạn cùng phòng tôi là lưu học sinh mới. Cậu ấy dáng vô cùng cao, đôi mắt rất to.'],
        ['', '他 学习 汉语 很 努力 ， 成绩 不错 。 我 的 成绩 马马虎虎 。', 'Cậu ấy học tiếng Hán rất chăm chỉ, thành tích khá tốt. Thành tích của tôi tàm tạm.'],
      ],
      [
        { id: 'l7-r1', question: 'Trong ký túc xá có thiết bị nào?', options: ['Có điều hòa, không có ti vi', 'Có ti vi, không có điều hòa', 'Có cả điều hòa và ti vi', 'Không có cả hai'], answer: 'Có điều hòa, không có ti vi', explanation: 'Câu 1: 宿舍里有空调，没有电视。' },
        { id: 'l7-r2', question: 'Ngoại hình của bạn cùng phòng được miêu tả ra sao?', options: ['Dáng rất cao, mắt rất to', 'Tóc rất dài', 'Dáng nhỏ bé', 'Không miêu tả'], answer: 'Dáng rất cao, mắt rất to', explanation: 'Câu 2: 他个子非常高，眼睛很大。' },
        { id: 'l7-r3', question: 'Thành tích học tập của người viết ("Tôi") thế nào?', options: ['Tàm tạm (马马虎虎)', 'Vô cùng xuất sắc', 'Khá tốt (不错)', 'Chưa thi'], answer: 'Tàm tạm (马马虎虎)', explanation: 'Câu cuối: 我的成绩马马虎虎。' },
      ]
    ),
  },
  {
    lessonNumber: 8,
    title: 'Bài 8: Tên tuổi, Điện thoại & Sinh hoạt',
    subtitle: 'Hỏi họ tên (贵姓/叫什么), quốc tịch, số điện thoại và sinh hoạt hằng ngày',
    matchTitles: ['Thông tin cá nhân', 'Sinh hoạt hằng ngày'],
    grammarHighlights: [
      { pattern: '您贵姓？ / 你叫什么名字？', explanation: 'Dùng 您贵姓 hỏi họ một cách trang trọng; trả lời bằng 我姓... (không nói 我贵姓).' },
      { pattern: '跟 + Ai đó + 一起 + Động từ', explanation: 'Diễn tả cùng ai đó làm việc gì (我跟朋友一起学习).' },
      { pattern: 'Số điện thoại: 电话号码是多少？', explanation: 'Đọc từng chữ số; 几 dùng hỏi số nhỏ (<10), 多少 hỏi số lớn hoặc số điện thoại.' },
    ],
    sentences: [
      makeSentenceQ('l8-s1', 8, 'Hỏi họ trang trọng và tên gọi (3 chỗ trống)', '请问 ， 您 [贵姓] ？ 您 [叫] 什么 [名字] ？', [['贵姓', '号码', '房间', '晚上'], ['叫', '住', '教', '做'], ['名字', '电话', '国', '天']], 'Xin hỏi, quý danh của ngài là gì? Ngài tên là gì?', '您贵姓 là cách hỏi họ lịch sự nhất.'),
      makeSentenceQ('l8-s2', 8, 'Hỏi quốc tịch: Bạn là người nước nào? (2 chỗ trống)', '你 是 [哪] [国] 人 ？', [['哪', '谁', '几', '每'], ['国', '位', '天', '号']], 'Bạn là người nước nào?', '哪国人 (người nước nào).'),
      makeSentenceQ('l8-s3', 8, 'Vị này là ai? Cô ấy dạy chúng tôi tiếng Hán (2 chỗ trống)', '这 [位] 是 [谁] ？ —— 她 教 我们 汉语 。', [['位', '个', '本', '杯'], ['谁', '哪', '几', '什么']], 'Vị này là ai? — Cô ấy dạy chúng tôi tiếng Hán.', 'Lượng từ 位 biểu thị sự tôn trọng với người.'),
      makeSentenceQ('l8-s4', 8, 'Tôi thường cùng bạn học buổi tối học bài (3 chỗ trống)', '我 [常常] [跟] 同学 [一起] 学习 。', [['常常', '有时候', '很', '不'], ['跟', '离', '在', '去'], ['一起', '多少', '怎么', '极了']], 'Tôi thường xuyên cùng bạn học học tập.', 'Cấu trúc: 跟 + người + 一起 + động từ.'),
      makeSentenceQ('l8-s5', 8, 'Số phòng và số điện thoại của bạn là bao nhiêu? (2 chỗ trống)', '你 [住] 几 号 [房间] ？ 电话 号码 是 多少 ？', [['住', '教', '叫', '做'], ['房间', '名字', '下午', '晚上']], 'Bạn ở phòng số mấy? Số điện thoại là bao nhiêu?', '住几号房间: sống ở phòng số mấy.'),
      makeSentenceQ('l8-s6', 8, 'Buổi chiều tôi thường nghỉ ngơi, buổi tối ngủ', '我 下午 有时候 [休息] ， 晚上 睡觉 。', [['休息', '贵姓', '号码', '房间']], 'Buổi chiều đôi khi tôi nghỉ ngơi, buổi tối đi ngủ.', '休息 là nghỉ ngơi; 睡觉 là ngủ.'),
    ],
    speakingSentences: [
      makeSpeaking('l8-sp1', '请问 ， 您 贵姓 ？ 你 叫 什么 名字 ？', 'Xin hỏi, quý danh ngài là gì? Bạn tên gì?', 'Đọc rõ 贵姓 (guìxìng) hai thanh 4 liên tiếp.'),
      makeSpeaking('l8-sp2', '你 的 电话 号码 是 多少 ？', 'Số điện thoại của bạn là bao nhiêu?', 'Nhấn nhẹ cụm 电话号码 (diànhuà hàomǎ).'),
      makeSpeaking('l8-sp3', '我 常常 跟 朋友 一起 学习 汉语 。', 'Tôi thường cùng bạn bè học tiếng Hán.', 'Ngắt nhịp nhẹ sau 朋友 để câu trôi chảy.'),
    ],
    readingPassage: makeReading(
      'Làm quen và xin số điện thoại (Hội thoại Bài 8)',
      'dialogue',
      [
        ['A', '请问 ， 您 贵姓 ？ 您 是 哪 国 人 ？', 'Xin hỏi, quý danh của ngài là gì? Ngài là người nước nào?'],
        ['B', '我 姓 老师'.replace('老师', '') + '你好', ''].filter(() => false)
      ].filter(() => false)
    ),
  },
];

// Let's write clean complete specs for Lessons 8–15 below without placeholder arrays!
LESSONS_SPEC.pop(); // remove incomplete L8 and push full L8..L15

LESSONS_SPEC.push(
  {
    lessonNumber: 8,
    title: 'Bài 8: Tên tuổi, Điện thoại & Sinh hoạt',
    subtitle: 'Hỏi họ tên (贵姓/叫什么), quốc tịch, số điện thoại và sinh hoạt hằng ngày',
    matchTitles: ['Thông tin cá nhân', 'Sinh hoạt hằng ngày'],
    grammarHighlights: [
      { pattern: '您贵姓？ / 你叫什么名字？', explanation: 'Dùng 您贵姓 hỏi họ trang trọng; trả lời bằng 我姓... (không nói 我贵姓).' },
      { pattern: '跟 + Ai đó + 一起 + Động từ', explanation: 'Diễn tả cùng ai đó làm việc gì (我跟朋友一起学习).' },
      { pattern: 'Số điện thoại & Phòng ở: 几号房间 / 电话号码', explanation: 'Hỏi số phòng dùng 几号房间; hỏi số điện thoại dùng 电话号码是多少？' },
    ],
    sentences: [
      makeSentenceQ('l8-s1', 8, 'Hỏi họ trang trọng và tên gọi (3 chỗ trống)', '请问 ， 您 [贵姓] ？ 您 [叫] 什么 [名字] ？', [['贵姓', '号码', '房间', '晚上'], ['叫', '住', '教', '做'], ['名字', '电话', '国', '天']], 'Xin hỏi, quý danh của ngài là gì? Ngài tên là gì?', '您贵姓 là cách hỏi họ lịch sự nhất.'),
      makeSentenceQ('l8-s2', 8, 'Hỏi quốc tịch: Bạn là người nước nào? (2 chỗ trống)', '你 是 [哪] [国] 人 ？', [['哪', '谁', '几', '每'], ['国', '位', '天', '号']], 'Bạn là người nước nào?', '哪国人: người nước nào.'),
      makeSentenceQ('l8-s3', 8, 'Vị này là ai? Cô ấy dạy chúng tôi tiếng Hán (2 chỗ trống)', '这 [位] 是 [谁] ？ —— 她 教 我们 汉语 。', [['位', '个', '本', '杯'], ['谁', '哪', '几', '什么']], 'Vị này là ai? — Cô ấy dạy chúng tôi tiếng Hán.', 'Lượng từ 位 biểu thị sự kính trọng.'),
      makeSentenceQ('l8-s4', 8, 'Tôi thường cùng bạn học buổi tối học bài (3 chỗ trống)', '我 [常常] [跟] 同学 [一起] 学习 。', [['常常', '有时候', '很', '不'], ['跟', '离', '在', '去'], ['一起', '多少', '极了', '一下儿']], 'Tôi thường xuyên cùng bạn học học tập.', 'Cấu trúc: 跟 + người + 一起 + động từ.'),
      makeSentenceQ('l8-s5', 8, 'Bạn ở phòng số mấy? Số điện thoại là bao nhiêu? (2 chỗ trống)', '你 [住] 几 号 [房间] ？ 电话 号码 是 多少 ？', [['住', '教', '叫', '做'], ['房间', '名字', '下午', '晚上']], 'Bạn ở phòng số mấy? Số điện thoại là bao nhiêu?', '住几号房间: sống ở phòng số mấy.'),
      makeSentenceQ('l8-s6', 8, 'Buổi chiều đôi khi tôi nghỉ ngơi, buổi tối ngủ', '我 下午 有时候 [休息] ， 晚上 睡觉 。', [['休息', '贵姓', '号码', '房间']], 'Buổi chiều đôi khi tôi nghỉ ngơi, buổi tối ngủ.', '休息 là nghỉ ngơi; 睡觉 là ngủ.'),
    ],
    speakingSentences: [
      makeSpeaking('l8-sp1', '请问 ， 您 贵姓 ？ 你 叫 什么 名字 ？', 'Xin hỏi, quý danh ngài là gì? Bạn tên gì?', 'Đọc rõ 贵姓 (guìxìng) hai thanh 4 liên tiếp.'),
      makeSpeaking('l8-sp2', '你 的 电话 号码 是 多少 ？', 'Số điện thoại của bạn là bao nhiêu?', 'Đọc đều nhịp 电话号码 (diànhuà hàomǎ).'),
      makeSpeaking('l8-sp3', '我 常常 跟 朋友 一起 学习 汉语 。', 'Tôi thường cùng bạn bè học tiếng Hán.', 'Ngắt nhịp nhẹ sau 朋友 để câu tự nhiên.'),
    ],
    readingPassage: makeReading(
      'Hỏi thăm phòng ở và sinh hoạt (Hội thoại Bài 8)',
      'dialogue',
      [
        ['A', '这 位 老师 是 谁 ？ 他 教 什么 ？', 'Vị thầy giáo này là ai? Thầy ấy dạy môn gì?'],
        ['B', '他 是 我们 班 的 老师 ， 他 教 我们 汉语 。', 'Thầy ấy là thầy giáo lớp mình, thầy dạy chúng ta tiếng Hán.'],
        ['A', '你 住 几 号 房间 ？ 你 的 电话 号码 是 多少 ？', 'Bạn ở phòng số mấy? Số điện thoại của bạn là bao nhiêu?'],
        ['B', '我 住 三 号 楼 二 一 五 号 房间 。 我 每 天 下午 休息 ， 晚上 跟 同屋 一起 学习 。', 'Tôi ở phòng 215 tòa nhà số 3. Mỗi buổi chiều tôi nghỉ ngơi, buổi tối cùng bạn cùng phòng học bài.'],
      ],
      [
        { id: 'l8-r1', question: 'Vị thầy giáo được nhắc đến dạy môn gì?', options: ['Dạy tiếng Hán (汉语)', 'Dạy toán', 'Không rõ', 'Là sinh viên mới'], answer: 'Dạy tiếng Hán (汉语)', explanation: 'B trả lời: 他教我们汉语。' },
        { id: 'l8-r2', question: 'Người B ở phòng số bao nhiêu?', options: ['Phòng 215, tòa nhà số 3', 'Phòng 315, tòa nhà số 2', 'Phòng 5, tòa nhà số 1', 'Phòng 125, tòa nhà số 3'], answer: 'Phòng 215, tòa nhà số 3', explanation: 'B nói: 我住三号楼二一五号房间。' },
        { id: 'l8-r3', question: 'Buổi tối hằng ngày người B làm gì?', options: ['Học bài cùng bạn cùng phòng', 'Đi ngủ ngay', 'Đi ngân hàng', 'Mua từ điển'], answer: 'Học bài cùng bạn cùng phòng', explanation: 'Câu cuối: 晚上跟同屋一起学习。' },
      ]
    ),
  },
  {
    lessonNumber: 9,
    title: 'Bài 9: Nghề nghiệp & Gia đình',
    subtitle: 'Số người trong gia đình (几口人), hỏi tuổi (多大) và nghề nghiệp',
    matchTitles: ['Thành viên & Gia đình', 'Nghề nghiệp & Công việc'],
    grammarHighlights: [
      { pattern: '你家有几口人？', explanation: 'Lượng từ 口 dùng riêng khi đếm số nhân khẩu trong gia đình.' },
      { pattern: '今年多大？ (Hỏi tuổi)', explanation: 'Dùng 多大 hỏi tuổi người lớn/thanh niên, 几岁 hỏi trẻ nhỏ; câu trả lời không cần 是 (我今年二十岁).' },
      { pattern: '在 + Địa điểm + 工作', explanation: 'Giới từ 在 + nơi làm việc đứng TRƯỚC động từ 工作 (他在医院工作).' },
    ],
    sentences: [
      makeSentenceQ('l9-s1', 9, 'Nhà bạn có mấy người? (3 chỗ trống)', '你 [家] 有 [几] [口] 人 ？', [['家', '公司', '医院', '学校'], ['几', '谁', '哪', '每'], ['口', '本', '杯', '瓶']], 'Nhà bạn có mấy người?', 'Đếm người trong gia đình dùng lượng từ 口.'),
      makeSentenceQ('l9-s2', 9, 'Bố tôi làm bác sĩ ở bệnh viện (3 chỗ trống)', '我 [父亲] 在 医院 [工作] ， 他 是 [医生] 。', [['父亲', '母亲', '奶奶', '姐妹'], ['工作', '睡觉', '休息', '学习'], ['医生', '司机', '记者', '经理']], 'Bố tôi làm việc ở bệnh viện, ông là bác sĩ.', '在 + địa điểm đứng trước động từ 工作.'),
      makeSentenceQ('l9-s3', 9, 'Mẹ tôi là giám đốc công ty (2 chỗ trống)', '我 [母亲] 是 公司 的 [经理] 。', [['母亲', '爷爷', '兄弟', '儿子'], ['经理', '名片', '秘密', '年纪']], 'Mẹ tôi là giám đốc của công ty.', '公司经理: giám đốc công ty.'),
      makeSentenceQ('l9-s4', 9, 'Hỏi tuổi năm nay (2 chỗ trống)', '你 [今年] [多] 大 ？ —— 这 是 秘密 ！', [['今年', '最近', '下午', '晚上'], ['多', '几', '谁', '哪']], 'Năm nay bạn bao nhiêu tuổi? — Đây là bí mật!', '多大 dùng hỏi tuổi.'),
      makeSentenceQ('l9-s5', 9, 'Cô ấy là con gái một, không có anh chị em (2 chỗ trống)', '她 是 [独生女] ， 没有 兄弟 [姐妹] 。', [['独生女', '售货员', '职员', '记者'], ['姐妹', '父母', '爷爷', '奶奶']], 'Cô ấy là con gái một, không có anh chị em.', '兄弟姐妹: anh chị em.'),
      makeSentenceQ('l9-s6', 9, 'Tôi rất nhớ bố mẹ và ông bà nội', '我 很 [想] 父母 、 爷爷 和 奶奶 。', [['想', '住', '教', '换']], 'Tôi rất nhớ bố mẹ, ông nội và bà nội.', 'Động từ 想 (Bài 9) mang nghĩa nhớ nhung.'),
    ],
    speakingSentences: [
      makeSpeaking('l9-sp1', '你 家 有 几 口 人 ？ 我 家 有 四 口 人 。', 'Nhà bạn có mấy người? Nhà tôi có bốn người.', 'Biến điệu thanh 3: 有几口 đọc nhẹ nhàng, rõ nhịp.'),
      makeSpeaking('l9-sp2', '我 父亲 是 医生 ， 母亲 是 公司 职员 。', 'Bố tôi là bác sĩ, mẹ là nhân viên công ty.', 'Đọc chuẩn 职员 (zhíyuán) và 医生 (yīshēng).'),
      makeSpeaking('l9-sp3', '这 是 我 的 名片 ， 我 是 记者 。', 'Đây là danh thiếp của tôi, tôi là phóng viên.', 'Phát âm rõ 记者 (jìzhě).'),
    ],
    readingPassage: makeReading(
      'Gia đình và nghề nghiệp (Đoạn văn Bài 9)',
      'narrative',
      [
        ['', '我 家 有 五 口 人 ： 爷爷 、 奶奶 、 父母 和 我 。 我 是 独生女 ， 没有 兄弟 姐妹 。', 'Nhà tôi có 5 người: ông nội, bà nội, bố mẹ và tôi. Tôi là con gái một, không có anh chị em.'],
        ['', '我 父亲 是 医生 ， 在 医院 工作 。 我 母亲 是 公司 的 经理 。', 'Bố tôi là bác sĩ, làm việc ở bệnh viện. Mẹ tôi là giám đốc công ty.'],
        ['', '爷爷 、 奶奶 年纪 很 大 ， 他们 不 工作 ， 每 天 在 家 休息 。 我 很 想 他们 ！', 'Ông bà nội tuổi đã cao, ông bà không làm việc, hằng ngày ở nhà nghỉ ngơi. Tôi rất nhớ họ!'],
      ],
      [
        { id: 'l9-r1', question: 'Nhà nhân vật "Tôi" có bao nhiêu người?', options: ['5 người (五口人)', '4 người (四口人)', '3 người (三口人)', '6 người (六口人)'], answer: '5 người (五口人)', explanation: 'Câu 1: 我家有五口人：爷爷、奶奶、父母和我。' },
        { id: 'l9-r2', question: 'Nghề nghiệp của bố và mẹ lần lượt là gì?', options: ['Bố là bác sĩ, mẹ là giám đốc công ty', 'Bố là tài xế, mẹ là phóng viên', 'Bố là nhân viên bán hàng, mẹ là giáo viên', 'Cả hai đều là bác sĩ'], answer: 'Bố là bác sĩ, mẹ là giám đốc công ty', explanation: 'Câu 2: 我父亲是医生... 我母亲是公司的经理。' },
        { id: 'l9-r3', question: 'Ông bà nội hằng ngày làm gì?', options: ['Nghỉ ngơi ở nhà', 'Làm việc ở công ty', 'Làm việc ở bệnh viện', 'Đi học tiếng Hán'], answer: 'Nghỉ ngơi ở nhà', explanation: 'Câu 3: 他们不工作，每天在家休息。' },
      ]
    ),
  },
  {
    lessonNumber: 10,
    title: 'Bài 10: Thời gian & Lịch hẹn',
    subtitle: 'Giờ giấc (点/分/刻/半/差), ngày tháng thứ và hẹn gặp với 咱们...吧',
    matchTitles: ['Thời gian & Giờ giấc', 'Ngày tháng & Lịch trình'],
    grammarHighlights: [
      { pattern: 'Cách đọc giờ: 点 / 分 / 刻 (15 phút) / 半 (rưỡi) / 差 (kém)', explanation: 'Ví dụ: 八点一刻 (8:15), 九点半 (9:30), 差五分十点 (10 giờ kém 5).' },
      { pattern: 'Từ... đến...: 从……到……', explanation: 'Biểu thị khoảng thời gian từ mốc đầu đến mốc cuối (从八点到十二点).' },
      { pattern: 'Đề nghị nhẹ nhàng với 咱们...吧', explanation: '咱们 bao gồm cả người nói và người nghe; 吧 ở cuối câu mang nghĩa "nhé, đi".' },
    ],
    sentences: [
      makeSentenceQ('l10-s1', 10, 'Hỏi giờ hiện tại: Bây giờ là mấy giờ? (3 chỗ trống)', '[现在] 几 [点] ？ —— 八 点 [半] 。', [['现在', '今天', '明天', '昨天'], ['点', '年', '月', '号'], ['半', '差', '床', '行']], 'Bây giờ là mấy giờ? — Tám giờ rưỡi.', '现在几点？ là cách hỏi giờ chuẩn.'),
      makeSentenceQ('l10-s2', 10, 'Chúng ta 7 giờ 15 xuất phát ở cổng nhé! (3 chỗ trống)', '[咱们] 七 点 一 [刻] 在 门口 [出发] 吧 ！', [['咱们', '今天', '生日', '星期'], ['刻', '年', '月', '天'], ['出发', '起床'.replace('起床','起'), '下课', '上课']], 'Chúng ta 7 giờ 15 xuất phát ở cổng nhé!', '一刻 = 15 phút; 吧 cuối câu biểu thị lời rủ rê.'),
      makeSentenceQ('l10-s3', 10, 'Buổi sáng 8 giờ vào học, 12 giờ tan học (2 chỗ trống)', '我们 上午 八 点 [上课] ， 十二 点 [下课] 。'.replace('十二', '十 二'), [['上课', '见面', '出发', '睡觉'], ['下课', '早饭', '午饭', '晚饭']], 'Buổi sáng 8 giờ chúng tôi vào học, 12 giờ tan học.', '上课 (vào học) ↔ 下课 (tan học).'),
      makeSentenceQ('l10-s4', 10, 'Hôm nay là thứ mấy, ngày mấy tháng mấy? (2 chỗ trống)', '[今天] 是 [星期] 几 ？ —— 星期天 。', [['今天', '现在', '时候', '门口'], ['星期', '生日', '早饭', '晚饭']], 'Hôm nay là thứ mấy? — Chủ nhật.', '星期几 dùng hỏi thứ trong tuần.'),
      makeSentenceQ('l10-s5', 10, 'Ngày mai là sinh nhật của mẹ tôi (2 chỗ trống)', '[明天] 是 我 妈妈 的 [生日] 。', [['明天', '现在', '门口', '时候'], ['生日', '午饭', '早饭', '星期']], 'Ngày mai là sinh nhật mẹ tôi.', '生日: sinh nhật.'),
      makeSentenceQ('l10-s6', 10, 'Tôi đợi bạn ở cổng trường, được không? (2 chỗ trống)', '我 在 学校 门口 [等] 你 ， [行] 吗 ？', [['等', '差', '起', '住'], ['行', '半', '刻', '啊']], 'Tôi đợi bạn ở cổng trường, được không?', '行吗？ (Có được không?).'),
    ],
    speakingSentences: [
      makeSpeaking('l10-sp1', '现在 几 点 ？ 现在 差 一 刻 八 点 。', 'Bây giờ là mấy giờ? Bây giờ là 8 giờ kém 15.', 'Phát âm rõ 差一刻 (chà yí kè).'),
      makeSpeaking('l10-sp2', '咱们 明天 早上 七 点 半 在 门口 见面 吧 ！', 'Sáng mai 7 giờ rưỡi chúng ta gặp nhau ở cổng nhé!', 'Ngắt nhịp nhẹ giữa mốc thời gian và địa điểm.'),
      makeSpeaking('l10-sp3', '我 上午 八 点 上课 ， 十 二 点 吃 午饭 。', 'Sáng 8 giờ tôi vào học, 12 giờ ăn trưa.', 'Phân biệt 上课 (shàngkè) và 午饭 (wǔfàn).'),
    ],
    readingPassage: makeReading(
      'Lịch trình một ngày thứ Hai (Đoạn văn Bài 10)',
      'narrative',
      [
        ['', '今天 是 星期 一 。 我 早上 六 点 半 起 床 ， 七 点 吃 早饭 。', 'Hôm nay là thứ Hai. Sáng 6 giờ rưỡi tôi thức dậy, 7 giờ ăn sáng.'],
        ['', '上午 八 点 上课 ， 十 一 点 三 刻 下课 。 十 二 点 我 跟 同屋 在 食堂 吃 午饭 。', 'Buổi sáng 8 giờ vào học, 11 giờ 45 tan học. 12 giờ tôi cùng bạn cùng phòng ăn trưa ở nhà ăn.'],
        ['', '明天 是 我 朋友 的 生日 。 咱们 明天 晚上 六 点 在 学校 门口 见面 吧 ！', 'Ngày mai là sinh nhật bạn tôi. Tối mai 6 giờ chúng ta gặp nhau ở cổng trường nhé!'],
      ],
      [
        { id: 'l10-r1', question: 'Nhân vật thức dậy lúc mấy giờ?', options: ['6 giờ 30 sáng (六点半)', '7 giờ sáng', '8 giờ sáng', '6 giờ 15 sáng'], answer: '6 giờ 30 sáng (六点半)', explanation: 'Câu 1: 我早上六点半起床。' },
        { id: 'l10-r2', question: 'Buổi sáng mấy giờ tan học?', options: ['11 giờ 45 (十一点三刻)', '11 giờ 15', '12 giờ đúng', '11 giờ 30'], answer: '11 giờ 45 (十一点三刻)', explanation: '三刻 = 3 khắc = 45 phút (十一点三刻下课).' },
        { id: 'l10-r3', question: 'Họ hẹn gặp nhau lúc nào và ở đâu vào ngày mai?', options: ['6 giờ tối ở cổng trường', '7 giờ sáng ở nhà ăn', '8 giờ sáng ở phòng học', '12 giờ trưa ở thư viện'], answer: '6 giờ tối ở cổng trường', explanation: 'Câu cuối: 咱们明天晚上六点在学校门口见面吧！' },
      ]
    ),
  },
  {
    lessonNumber: 11,
    title: 'Bài 11: Phương vị & Không gian',
    subtitle: 'Phương vị từ (东/南/西/北, 前/后/左/右/上/下/里/对面/旁边) và câu tồn hiện',
    matchTitles: ['Phương vị & Vị trí', 'Đồ vật & Địa điểm'],
    grammarHighlights: [
      { pattern: 'A 在 B 的 + Phương vị từ', explanation: 'Chỉ vị trí của A so với B (超市在医院的对面、台灯在桌子上边).' },
      { pattern: 'Địa điểm + 有 + Vật (桌子上边有一张照片)', explanation: 'Câu tồn tại diễn tả ở đâu đó có vật gì.' },
      { pattern: 'Phó từ 还 (còn, vẫn còn)', explanation: 'Dùng bổ sung thêm vật/địa điểm (抽屉里边还有巧克力).' },
    ],
    sentences: [
      makeSentenceQ('l11-s1', 11, 'Rạp chiếu phim ở đối diện siêu thị (3 chỗ trống)', '[电影院] 在 [超市] 的 [对面] 。', [['电影院', '闹钟', '台灯', '抽屉'], ['超市', '眼镜', '照片', '巧克力'], ['对面', '块', '张', '还']], 'Rạp chiếu phim ở đối diện siêu thị.', 'Cấu trúc: A 在 B 的 + phương vị từ.'),
      makeSentenceQ('l11-s2', 11, 'Trên bàn có một chiếc đèn bàn và một tấm ảnh (3 chỗ trống)', '[桌子] [上边] 有 一 个 台灯 ， 还 有 一 [张] 照片 。', [['桌子', '饭馆', '药店', '超市'], ['上边', '东边', '南边', '西边'], ['张', '本', '瓶', '口']], 'Trên bàn có một cái đèn bàn, còn có một tấm ảnh.', 'Lượng từ cho ảnh (照片) là 张.'),
      makeSentenceQ('l11-s3', 11, 'Trong ngăn kéo có kính mắt và sô-cô-la (2 chỗ trống)', '[抽屉] [里边] 有 眼镜 和 巧克力 。', [['抽屉', '办公楼', '教学楼', '电影院'], ['里边', '北边', '南边', '对面']], 'Trong ngăn kéo có kính mắt và sô-cô-la.', '里边 nghĩa là bên trong.'),
      makeSentenceQ('l11-s4', 11, 'Tòa nhà giảng đường nằm giữa thư viện và nhà văn phòng (2 chỗ trống)', '[教学楼] 在 图书馆 和 办公楼 的 [中间] 。', [['教学楼', '闹钟', '鞋', '眼镜'], ['中间', '下边', '里边', '上边']], 'Tòa nhà giảng đường nằm giữa thư viện và tòa nhà văn phòng.', 'A 和 B 的中间: ở giữa A và B.'),
      makeSentenceQ('l11-s5', 11, 'Gần đây có hiệu thuốc và quán ăn không? (2 chỗ trống)', '[附近] 有 [药店] 和 饭馆 吗 ？', [['附近', '抽屉', '照片', '台灯'], ['药店', '闹钟', '鞋', '眼镜']], 'Gần đây có hiệu thuốc và quán ăn không?', '附近 chỉ khu vực lân cận.'),
      makeSentenceQ('l11-s6', 11, 'Phía bên trái quán ăn là hiệu sách, bên phải là ngân hàng (2 chỗ trống)', '饭馆 的 [左边] 是 书店 ， [右边] 是 银行 。', [['左边', '上边', '下边', '里边'], ['右边', '前边', '后边', '中间']], 'Bên trái quán ăn là hiệu sách, bên phải là ngân hàng.', 'Cặp đối xứng: 左边 (bên trái) ↔ 右边 (bên phải).'),
    ],
    speakingSentences: [
      makeSpeaking('l11-sp1', '教学楼 在 图书馆 和 办公楼 的 中间 。', 'Tòa nhà giảng đường ở giữa thư viện và tòa nhà văn phòng.', 'Đọc rõ 教学楼 (jiàoxuélóu) và 中间 (zhōngjiān).'),
      makeSpeaking('l11-sp2', '桌子 上边 有 台灯 、 闹钟 ， 还 有 一 张 照片 。', 'Trên bàn có đèn bàn, đồng hồ báo thức, còn có một tấm ảnh.', 'Chú ý thanh nhẹ ở 边 trong 上边 (shàngbian).'),
      makeSpeaking('l11-sp3', '超市 在 饭馆 的 对面 ， 药店 在 旁边 。', 'Siêu thị ở đối diện quán ăn, hiệu thuốc ở bên cạnh.', 'Phát âm rõ 对面 (duìmiàn) và 旁边 (pángbiān).'),
    ],
    readingPassage: makeReading(
      'Căn phòng và khu vực quanh trường (Đoạn văn Bài 11)',
      'narrative',
      [
        ['', '我 的 房间 里 有 一 张 桌子 。 桌子 上边 有 一 个 台灯 和 一 个 闹钟 。', 'Trong phòng tôi có một cái bàn. Trên bàn có một chiếc đèn bàn và một đồng hồ báo thức.'],
        ['', '桌子 下边 是 我 的 鞋 。 抽屉 里边 有 我 的 眼镜 ， 还 有 两 块 巧克力 。', 'Dưới bàn là giày của tôi. Trong ngăn kéo có kính mắt của tôi, còn có hai thanh sô-cô-la.'],
        ['', '学校 附近 很 方便'.replace('很 方便', '有 很 多 商店'), 'Xung quanh trường có rất nhiều cửa hàng.'],
        ['', '超市 在 饭馆 的 对面 ， 电影院 在 超市 的 左边 。 我 晚上 跟 男朋友 一起 去 看 电影 。', 'Siêu thị ở đối diện quán ăn, rạp chiếu phim ở bên trái siêu thị. Tối tôi cùng bạn trai đi xem phim.'],
      ],
      [
        { id: 'l11-r1', question: 'Đồ vật nào nằm ở TRONG ngăn kéo (抽屉里边)?', options: ['Kính mắt và 2 thanh sô-cô-la', 'Đèn bàn và đồng hồ báo thức', 'Đôi giày', 'Tấm ảnh'], answer: 'Kính mắt và 2 thanh sô-cô-la', explanation: 'Câu 2: 抽屉里边有我的眼镜，还有两块巧克力。' },
        { id: 'l11-r2', question: 'Rạp chiếu phim nằm ở đâu?', options: ['Ở bên trái siêu thị', 'Ở bên phải quán ăn', 'Ở trong tòa nhà văn phòng', 'Ở đối diện hiệu thuốc'], answer: 'Ở bên trái siêu thị', explanation: 'Câu cuối: 电影院在超市的左边。' },
        { id: 'l11-r3', question: 'Buổi tối nhân vật đi xem phim cùng ai?', options: ['Bạn trai (男朋友)', 'Bạn cùng phòng', 'Anh trai', 'Thầy giáo'], answer: 'Bạn trai (男朋友)', explanation: 'Câu cuối: 我晚上跟男朋友一起去看电影。' },
      ]
    ),
  },
  {
    lessonNumber: 12,
    title: 'Bài 12: Mua hoa quả & Văn phòng phẩm',
    subtitle: 'Hỏi giá theo cân (斤), câu hỏi lựa chọn 还是, lượng từ 支/辆/听 và tính tiền (一共/找钱)',
    matchTitles: ['Hoa quả & Mùi vị', 'Mua sắm & Thanh toán'],
    grammarHighlights: [
      { pattern: 'Câu hỏi lựa chọn: A 还是 B？', explanation: 'Dùng 还是 trong câu hỏi lựa chọn (你要红的还是蓝的？), không thêm 吗 cuối câu.' },
      { pattern: '怎么卖？ (Bán như thế nào?)', explanation: 'Dùng hỏi đơn giá khi mua hoa quả, hàng hóa (苹果怎么卖？).' },
      { pattern: '一共 (tổng cộng) & 找钱 (trả lại tiền thừa)', explanation: '一共二十块，找您五块零钱 (Tổng cộng 20 tệ, gửi lại ngài 5 tệ tiền lẻ).' },
    ],
    sentences: [
      makeSentenceQ('l12-s1', 12, 'Táo bán thế nào? — Ba tệ một cân (3 chỗ trống)', '[苹果] [怎么] [卖] ？ —— 三 块 一 斤 。', [['苹果', '零钱', '铅笔', '自行车'], ['怎么', '什么', '谁', '哪'], ['卖', '买', '尝', '数']], 'Táo bán thế nào? — Ba tệ một cân.', '怎么卖？ là mẫu câu chuẩn hỏi giá bán.'),
      makeSentenceQ('l12-s2', 12, 'Bạn muốn mua táo hay là mua quýt? (2 chỗ trống)', '你 要 买 苹果 [还是] 买 [橘子] ？', [['还是', '和', '也', '都'], ['橘子', '零钱', '铅笔', '圆珠笔']], 'Bạn muốn mua táo hay là mua quýt?', 'Câu hỏi lựa chọn dùng 还是.'),
      makeSentenceQ('l12-s3', 12, 'Quýt này rất tươi, nếm thử xem ngọt hay chua (3 chỗ trống)', '这 橘子 很 [新鲜] ， 你 [尝] 一下儿 ， [甜] 不 甜 ？', [['新鲜', '短', '蓝', '热'], ['尝', '数', '摘', '卖'], ['甜', '红', '凉', '零']], 'Quýt này rất tươi, bạn nếm thử chút xem có ngọt không?', '尝一下儿: nếm thử một chút.'),
      makeSentenceQ('l12-s4', 12, 'Tổng cộng bao nhiêu tiền? Còn mua thứ khác không? (2 chỗ trống)', '还 要 [别的] 吗 ？ —— 不要 了 ， [一共] 多少 钱 ？'.replace('不要', '不 要'), [['别的', '新鲜', '零钱', '东西'], ['一共', '还是', '怎么', '再']], 'Còn muốn thứ khác không? — Không cần nữa, tổng cộng bao nhiêu tiền?', '一共 + 多少钱: tổng cộng bao nhiêu tiền.'),
      makeSentenceQ('l12-s5', 12, 'Tôi mua hai cây bút chì, một cây bút bi và một chiếc xe đạp (3 chỗ trống)', '我 买 两 [支] 铅笔 、 一 支 [圆珠笔] ， 还 买 一 [辆] 自行车 。', [['支', '辆', '听', '斤'], ['圆珠笔', '西红柿', '苹果', '橘子'], ['辆', '支', '斤', '样']], 'Tôi mua hai cây bút chì, một cây bút bi, còn mua một chiếc xe đạp.', 'Lượng từ: 支 (bút), 辆 (xe cộ).'),
      makeSentenceQ('l12-s6', 12, 'Đưa bạn tiền, trả lại tôi 5 tệ tiền lẻ (2 chỗ trống)', '[给] 你 钱 ， [找] 我 五 块 零钱 。', [['给', '卖', '尝', '摘'], ['找', '数', '买', '换']], 'Đưa bạn tiền, trả lại tôi 5 tệ tiền lẻ.', '找钱 mang nghĩa thối lại tiền thừa.'),
    ],
    speakingSentences: [
      makeSpeaking('l12-sp1', '请问 ， 苹果 怎么 卖 ？ 三 块 五 一 斤 。', 'Xin hỏi, táo bán thế nào? Ba tệ rưỡi một cân.', 'Phân biệt thanh 3 của 买 (mǎi - mua) và thanh 4 của 卖 (mài - bán).'),
      makeSpeaking('l12-sp2', '你 要 红 的 还是 蓝 的 ？', 'Bạn muốn cái màu đỏ hay màu xanh lam?', 'Đọc rõ 还是 (háishi).'),
      makeSpeaking('l12-sp3', '一共 二 十 五 块 ， 找 您 五 块 零钱 。', 'Tổng cộng 25 tệ, gửi lại ngài 5 tệ tiền lẻ.', 'Đọc liền mạch 一共 (yígòng) và 零钱 (língqián).'),
    ],
    readingPassage: makeReading(
      'Đi mua hoa quả và nước giải khát (Hội thoại Bài 12)',
      'dialogue',
      [
        ['售货员', '你好 ！ 要 买 点儿'.replace('点儿', '什么') + ' 东西 ？ 苹果 和 橘子 都 很 新鲜 ！', 'Xin chào! Muốn mua đồ gì? Táo và quýt đều rất tươi!'],
        ['顾客', '苹果 怎么 卖 ？ 橘子 甜 不 甜 ？', 'Táo bán thế nào? Quýt có ngọt không?'],
        ['售货员', '苹果 四 块 一 斤 ， 橘子 三 块 一 斤 。 你 尝 一下儿 ， 非常 甜 ， 不 酸 ！', 'Táo 4 tệ một cân, quýt 3 tệ một cân. Bạn nếm thử chút đi, vô cùng ngọt, không chua!'],
        ['顾客', '好 ， 我 要 两 斤 苹果 、 三 斤 橘子 ， 再 要 两 听 凉 的 啤酒 。', 'Được, tôi lấy 2 cân táo, 3 cân quýt, thêm 2 lon bia lạnh nữa.'],
        ['售货员', '还 要 别的 吗 ？ 一共 二 十 五 块 。 给 您 找 五 块 零钱 。', 'Còn lấy gì khác không? Tổng cộng 25 tệ. Gửi lại ngài 5 tệ tiền lẻ.'],
      ],
      [
        { id: 'l12-r1', question: 'Giá của 1 cân táo và 1 cân quýt là bao nhiêu?', options: ['Táo 4 tệ/cân, quýt 3 tệ/cân', 'Táo 3 tệ/cân, quýt 4 tệ/cân', 'Cả hai đều 5 tệ/cân', 'Táo 2 tệ/cân, quýt 3 tệ/cân'], answer: 'Táo 4 tệ/cân, quýt 3 tệ/cân', explanation: 'Nhân viên nói: 苹果四块一斤，橘子三块一斤。' },
        { id: 'l12-r2', question: 'Khách hàng mua thêm loại đồ uống nào?', options: ['2 lon bia lạnh (两听凉的啤酒)', '3 chai nước khoáng nóng', '2 cốc cà phê', '1 chai sữa bò'], answer: '2 lon bia lạnh (两听凉的啤酒)', explanation: 'Khách nói: 再要两听凉的啤酒。' },
        { id: 'l12-r3', question: 'Tổng số tiền phải trả là bao nhiêu?', options: ['25 tệ (二十五块)', '30 tệ', '5 tệ', '17 tệ'], answer: '25 tệ (二十五块)', explanation: 'Câu cuối: 一共二十五块。' },
      ]
    ),
  },
  {
    lessonNumber: 13,
    title: 'Bài 13: Quần áo, Màu sắc & Giá cả',
    subtitle: 'Mặc thử (试), cấu trúc 又...又..., phân biệt 有点儿 và 一点儿, lượng từ 件/条/双',
    matchTitles: ['Quần áo & Phụ kiện', 'Chất lượng & Đánh giá'],
    grammarHighlights: [
      { pattern: '又 + Tính từ 1 + 又 + Tính từ 2', explanation: 'Diễn tả hai đặc điểm cùng tồn tại (这件衬衣又好看又便宜: Vừa đẹp vừa rẻ).' },
      { pattern: '有点儿 + Tính từ ↔ Tính từ + 一点儿', explanation: '有点儿 đứng trước tính từ (thường chê hơi quá: 有点儿贵); 一点儿 đứng sau tính từ (muốn hơn một chút: 便宜一点儿).' },
      { pattern: 'Lượng từ trang phục: 件 (áo), 条 (quần), 双 (giày)', explanation: '一件衬衣 (1 chiếc áo sơ mi), 一条裤子 (1 chiếc quần), 一双鞋 (1 đôi giày).' },
    ],
    sentences: [
      makeSentenceQ('l13-s1', 13, 'Tôi có thể mặc thử chiếc áo sơ mi trắng này không? (3 chỗ trống)', '我 [可以] [试] 一下儿 这 [件] 白 衬衣 吗 ？', [['可以', '只', '左右', '有点儿'], ['试', '算', '带', '用'], ['件', '条', '双', '辆']], 'Tôi có thể mặc thử chiếc áo sơ mi trắng này một chút không?', 'Lượng từ cho áo sơ mi (衬衣) là 件.'),
      makeSentenceQ('l13-s2', 13, 'Chiếc quần này hơi dài, có cỡ nhỏ hơn một chút không? (3 chỗ trống)', '这 [条] 裤子 [有点儿] 长 ， 有 小 [一点儿] 的 号 吗 ？', [['条', '件', '双', '支'], ['有点儿', '一点儿', '可以', '只'], ['一点儿', '有点儿', '左右', '真丝']], 'Chiếc quần này hơi dài, có cỡ nhỏ hơn một chút không?', '有点儿 đứng TRƯỚC tính từ (有点儿长); 一点儿 đứng SAU tính từ (小一点儿).'),
      makeSentenceQ('l13-s3', 13, 'Đôi giày này chất lượng tốt, vừa đẹp vừa rẻ (3 chỗ trống)', '这 [双] 鞋 [质量] 很 好 ， 样子 好看 ， 价钱 也 [便宜] 。', [['双', '件', '条', '张'], ['质量', '牌子', '手机', '雨伞'], ['便宜', '乱', '老', '短']], 'Đôi giày này chất lượng rất tốt, kiểu dáng đẹp, giá cũng rẻ.', 'Lượng từ cho giày (鞋) là 双.'),
      makeSentenceQ('l13-s4', 13, 'Chiếc áo lụa tơ tằm này màu sắc rất đẹp và vừa vặn (2 chỗ trống)', '这 件 [真丝] 衬衣 颜色 很 好看 ， 非常 [合适] 。', [['真丝', '电脑', '雨伞', '手机'], ['合适', '乱', '老', '酸']], 'Chiếc áo sơ mi lụa này màu sắc rất đẹp, vô cùng vừa vặn.', '合适: vừa vặn, phù hợp.'),
      makeSentenceQ('l13-s5', 13, 'Tôi chỉ mang theo khoảng một nghìn tệ (2 chỗ trống)', '我 [只] [带] 了 一 千 块 左右 。', [['只', '可以', '有点儿', '还'], ['带', '试', '算', '买']], 'Tôi chỉ mang theo khoảng một nghìn tệ.', '左右 đặt sau số lượng mang nghĩa "khoảng chừng".'),
      makeSentenceQ('l13-s6', 13, 'Tôi muốn mua một chiếc điện thoại mới cho em gái (2 chỗ trống)', '我 [想] [给] 妹妹 买 一 个 新 手机 。', [['想', '算', '试', '用'], ['给', '离', '跟', '在']], 'Tôi muốn mua một chiếc điện thoại mới cho em gái.', 'Giới từ 给 + người + động từ: làm gì cho ai.'),
    ],
    speakingSentences: [
      makeSpeaking('l13-sp1', '我 可以 试 一下儿 这 件 白 衬衣 吗 ？', 'Tôi có thể mặc thử chiếc áo sơ mi trắng này không?', 'Phân biệt 件 (jiàn) và 衬衣 (chènyī).'),
      makeSpeaking('l13-sp2', '这 条 裤子 有点儿 贵 ， 便宜 一点儿 吧 ！', 'Chiếc quần này hơi đắt, rẻ hơn một chút đi!', 'Nhấn đúng vị trí 有点儿 (trước 贵) và 一点儿 (sau 便宜).'),
      makeSpeaking('l13-sp3', '这 种 牌子 的 电脑 质量 很 好 。', 'Máy tính của nhãn hiệu này chất lượng rất tốt.', 'Đọc rõ 牌子 (páizi) và 质量 (zhìliàng).'),
    ],
    readingPassage: makeReading(
      'Mua áo sơ mi và quần ở cửa hàng (Hội thoại Bài 13)',
      'dialogue',
      [
        ['售货员', '你好 ！ 你 想 买 什么 ？', 'Xin chào! Bạn muốn mua gì?'],
        ['顾客', '我 想 买 一 件 白 衬衣 和 一 条 蓝 裤子 。 这 件 真丝 衬衣 可以 试 一下儿 吗 ？', 'Tôi muốn mua một chiếc áo sơ mi trắng và một chiếc quần xanh. Áo sơ mi lụa này có thể thử chút không?'],
        ['售货员', '当然 可以 ！ 样子 非常 好看 ， 非常 合适 ！', 'Đương nhiên được! Kiểu dáng vô cùng đẹp, vô cùng vừa vặn!'],
        ['顾客', '价钱 多少 ？', 'Giá bao nhiêu?'],
        ['售货员', '衬衣 二 百 块 ， 裤子 一 百 五 十 块 。', 'Áo sơ mi 200 tệ, quần 150 tệ.'],
        ['顾客', '有点儿 贵 ， 算 便宜 一点儿 吧 ！ 我 只 带 了 三 百 块 左右 。', 'Hơi đắt một chút, tính rẻ hơn chút đi! Tôi chỉ mang theo khoảng 300 tệ thôi.'],
      ],
      [
        { id: 'l13-r1', question: 'Khách hàng muốn mua những món đồ gì?', options: ['Một áo sơ mi trắng và một quần xanh lam', 'Một đôi giày trắng và một chiếc ô', 'Một máy tính và một điện thoại', 'Hai chiếc áo sơ mi đỏ'], answer: 'Một áo sơ mi trắng và một quần xanh lam', explanation: 'Khách nói: 我想买一件白衬衣和一条蓝裤子。' },
        { id: 'l13-r2', question: 'Giá gốc của cả áo sơ mi và quần cộng lại là bao nhiêu?', options: ['350 tệ (200 + 150)', '300 tệ', '200 tệ', '1000 tệ'], answer: '350 tệ (200 + 150)', explanation: 'Nhân viên báo: 衬衣二百块，裤子一百五十块。' },
        { id: 'l13-r3', question: 'Vì sao khách hàng xin giảm giá?', options: ['Vì thấy hơi đắt và chỉ mang khoảng 300 tệ', 'Vì chất lượng không tốt', 'Vì áo không vừa', 'Vì không thích màu trắng'], answer: 'Vì thấy hơi đắt và chỉ mang khoảng 300 tệ', explanation: 'Câu cuối: 有点儿贵... 我只带了三百块左右。' },
      ]
    ),
  },
  {
    lessonNumber: 14,
    title: 'Bài 14: Tại nhà hàng & Gọi món',
    subtitle: 'Gọi món (点菜), khẩu vị (辣/咸/苦/好吃), trả tiền (结账/请客) và cảm nhận (觉得/最)',
    matchTitles: ['Tại nhà hàng', 'Khẩu vị & Cảm nhận'],
    grammarHighlights: [
      { pattern: 'Phó từ 最 (nhất) + Tính từ / Động từ tâm lý', explanation: 'Biểu thị mức độ cao nhất (我最喜欢吃鱼香肉丝: Tôi thích ăn nhất món...).' },
      { pattern: '觉得 (cảm thấy) & 不过 (nhưng mà)', explanation: '我觉得菜很好吃，不过有点儿辣 (Tôi thấy món ăn rất ngon, nhưng mà hơi cay).' },
      { pattern: '请客 (mời khách) & 结账 (tính tiền)', explanation: '今天我请客 (Hôm nay tôi mời); 服务员，结账！(Phục vụ ơi, tính tiền!).' },
    ],
    sentences: [
      makeSentenceQ('l14-s1', 14, 'Phục vụ ơi, cho tôi xem thực đơn, tôi muốn gọi món (3 chỗ trống)', '[服务员] ， 请 给 我 [菜单] ， 我 要 [点] 菜 。', [['服务员', '小姐', '记者', '医生'], ['菜单', '餐巾纸', '饮料', '问题'], ['点', '付', '唱', '问']], 'Phục vụ ơi, xin đưa tôi thực đơn, tôi muốn gọi món.', '点菜 nghĩa là gọi món ăn.'),
      makeSentenceQ('l14-s2', 14, 'Tôi thích ăn nhất đậu phụ Ma Bà và canh chua cay (3 chỗ trống)', '我 [最] [喜欢] 吃 [麻婆豆腐] 和 酸辣汤 。', [['最', '稍', '只', '刚'.replace('刚', '就')], ['喜欢', '告诉', '听说', '问'], ['麻婆豆腐', '餐巾纸', '汉字', '问题']], 'Tôi thích ăn nhất đậu phụ Ma Bà và canh chua cay.', '最喜欢: thích nhất.'),
      makeSentenceQ('l14-s3', 14, 'Tôi thấy món này rất ngon, nhưng mà hơi cay và mặn (3 chỗ trống)', '我 [觉得] 这 个 菜 很 [好吃] ， [不过] 有点儿 辣 。', [['觉得', '听说', '告诉', '结账'], ['好吃', '好看', '难', '苦'], ['不过', '还是', '一共', '然后'.replace('然后','当然')]], 'Tôi thấy món này rất ngon, nhưng mà hơi cay.', '不过 biểu thị sự chuyển ý nhẹ "nhưng mà".'),
      makeSentenceQ('l14-s4', 14, 'Cho chúng tôi một ấm trà và hai bát cơm (2 chỗ trống)', '请 给 我们 一 [壶] 茶 和 两 [碗] 米饭 。', [['壶', '碗', '双', '条'], ['碗', '壶', '件', '支']], 'Xin cho chúng tôi một ấm trà và hai bát cơm.', '一壶茶 (một ấm trà), 两碗米饭 (hai bát cơm).'),
      makeSentenceQ('l14-s5', 14, 'Hôm nay tôi mời, để tôi thanh toán (2 chỗ trống)', '今天 我 [请客] ， 服务员 ， [结账] ！', [['请客', '结账', '上课', '见面'], ['结账', '请客', '下课', '出发']], 'Hôm nay tôi mời, phục vụ ơi, tính tiền!', '请客 (đãi khách) và 结账 (thanh toán).'),
      makeSentenceQ('l14-s6', 14, 'Nghe nói viết chữ Hán hơi khó nhưng rất thú vị (2 chỗ trống)', '[听说] 写 [汉字] 有点儿 难 ， 不过 很 有意思 。', [['听说', '告诉', '结账', '请客'], ['汉字', '菜单', '饮料', '歌']], 'Nghe nói viết chữ Hán hơi khó, nhưng mà rất thú vị.', '有意思: thú vị, hấp dẫn.'),
    ],
    speakingSentences: [
      makeSpeaking('l14-sp1', '服务员 ， 请 给 我 菜单 ， 我 要 点 菜 。', 'Phục vụ ơi, xin đưa tôi thực đơn, tôi muốn gọi món.', 'Đọc rõ 服务员 (fúwùyuán) và 菜单 (càidān).'),
      makeSpeaking('l14-sp2', '我 最 喜欢 吃 鱼香肉丝 和 麻婆豆腐 。', 'Tôi thích ăn nhất thịt xào vị cá và đậu phụ Ma Bà.', 'Đọc trôi chảy tên hai món ăn Tứ Xuyên quen thuộc.'),
      makeSpeaking('l14-sp3', '今天 我 请客 ， 菜 好吃 极了 ！', 'Hôm nay tôi mời, món ăn ngon vô cùng!', 'Bật hơi rõ âm q trong 请客 (qǐngkè).'),
    ],
    readingPassage: makeReading(
      'Bữa tối tại nhà hàng Trung Hoa (Hội thoại Bài 14)',
      'dialogue',
      [
        ['A', '今天 我 请客 ！ 听说 这 个 饭馆 的 菜 最 好吃 。', 'Hôm nay tôi mời! Nghe nói món ăn của quán này ngon nhất.'],
        ['服务员', '欢迎'.replace('欢迎', '你好') + ' ！ 请 看 菜单 ， 你们 要 点 什么 菜 ？', 'Xin chào! Mời xem thực đơn, hai bạn muốn gọi món gì?'],
        ['A', '我们 要 一 个 鱼香肉丝 、 一 个 麻婆豆腐 ， 还 要 两 碗 酸辣汤 和 一 壶 茶 。', 'Chúng tôi gọi một đĩa thịt xào vị cá, một đậu phụ Ma Bà, thêm hai bát canh chua cay và một ấm trà.'],
        ['B', '我 觉得 麻婆豆腐 好吃 极了 ， 不过 稍微'.replace('稍微', '有点儿') + ' 辣 ， 也 不 太 咸 。', 'Mình thấy đậu phụ Ma Bà ngon cực kỳ, nhưng mà hơi cay, cũng không quá mặn.'],
        ['A', '服务员 ， 请 给 我们 餐巾纸 ， 结账 吧 ！', 'Phục vụ ơi, xin cho chúng tôi giấy ăn và tính tiền nhé!'],
      ],
      [
        { id: 'l14-r1', question: 'Ai là người mời bữa ăn hôm nay?', options: ['Người A (今天我请客)', 'Người B', 'Nhân viên phục vụ', 'Cả hai chia đôi'], answer: 'Người A (今天我请客)', explanation: 'Câu 1: 今天我请客！' },
        { id: 'l14-r2', question: 'Họ gọi loại canh và đồ uống gì?', options: ['2 bát canh chua cay và 1 ấm trà', '2 lon bia và 1 bát cơm', '1 chai nước khoáng và cà phê', '2 cốc sữa bò'], answer: '2 bát canh chua cay và 1 ấm trà', explanation: 'A gọi: 还要两碗酸辣汤和一壶茶。' },
        { id: 'l14-r3', question: 'Người B cảm nhận món đậu phụ Ma Bà thế nào?', options: ['Cực kỳ ngon, hơi cay và không quá mặn', 'Quá mặn và đắng', 'Không ngon', 'Quá nhiều dầu'], answer: 'Cực kỳ ngon, hơi cay và không quá mặn', explanation: 'B nhận xét: 麻婆豆腐好吃极了，不过有点儿辣，也不太咸。' },
      ]
    ),
  },
  {
    lessonNumber: 15,
    title: 'Bài 15: Giao thông & Chỉ đường',
    subtitle: 'Phương tiện (地铁/公共汽车/出租车/火车/飞机), chỉ đường với 往/一直/拐 và liên từ 先...然后...',
    matchTitles: ['Phương tiện giao thông', 'Chỉ đường & Liên từ'],
    grammarHighlights: [
      { pattern: '先...然后... (Trước tiên... sau đó...)', explanation: 'Diễn tả trình tự 2 hành động liên tiếp (先一直走，然后往右拐).' },
      { pattern: '往 + Phương hướng + 走 / 拐', explanation: 'Giới từ 往 chỉ hướng di chuyển (往前走: đi thẳng về trước; 往左拐: rẽ trái).' },
      { pattern: 'Phân biệt 或者 (hoặc là - câu kể) và 还是 (hay là - câu hỏi)', explanation: 'Câu trần thuật dùng 或者 (坐地铁或者坐公共汽车); câu hỏi lựa chọn dùng 还是.' },
    ],
    sentences: [
      makeSentenceQ('l15-s1', 15, 'Chỉ đường: Trước tiên đi thẳng, đến ngã tư rồi rẽ phải (3 chỗ trống)', '[先] [一直] 走 ， 到 路口 [然后] 往 右边 拐 。', [['先', '或者', '可是', '应该'], ['一直', '还是', '非常', '比较'], ['然后', '不过', '还是', '或者']], 'Trước tiên đi thẳng, đến ngã tư rồi rẽ sang phải.', 'Trình tự chỉ đường chuẩn: 先...然后....'),
      makeSentenceQ('l15-s2', 15, 'Đi tàu điện ngầm vừa nhanh vừa thoải mái (3 chỗ trống)', '坐 [地铁] 又 [快] 又 [舒服] 。'.replace('又', '很').replace('又', '也 很'), [['地铁', '礼物', '技术', '花'], ['快', '重', '宽', '老'], ['舒服', '咸', '苦', '辣']], 'Đi tàu điện ngầm rất nhanh, cũng rất thoải mái.', '地铁 (tàu điện ngầm), 快 (nhanh), 舒服 (thoải mái).'),
      makeSentenceQ('l15-s3', 15, 'Đi bộ khoảng 500 mét là đến trạm xe buýt (3 chỗ trống)', '[走] 五 百 [米] 就 [到] 公共汽车 站 了 。', [['走', '骑', '拐', '送'], ['米', '公里', '站', '路'], ['到', '过', '拐', '送']], 'Đi bộ 500 mét là đến bến xe buýt rồi.', '就到...了: là đến nơi rồi.'),
      makeSentenceQ('l15-s4', 15, 'Cuối tuần tôi đi xe đạp hoặc đi taxi (2 chỗ trống)', '[周末] 我 骑 自行车 [或者] 坐 出租车 。', [['周末', '路口', '马路', '礼物'], ['或者', '还是', '可是', '应该']], 'Cuối tuần tôi đạp xe đạp hoặc đi taxi.', 'Trong câu trần thuật dùng 或者 (hoặc là).'),
      makeSentenceQ('l15-s5', 15, 'Con đường lớn này rất rộng, qua đường cần chú ý (2 chỗ trống)', '这 条 [马路] 很 [宽] ， 过 马路 应该 看 车 。', [['马路', '飞机', '火车', '礼物'], ['宽', '重', '甜', '酸']], 'Con đường cái này rất rộng, sang đường nên nhìn xe.', '马路 (đường cái), 宽 (rộng), 过马路 (qua đường).'),
      makeSentenceQ('l15-s6', 15, 'Tôi mua hoa và quà tặng bạn, nhưng mà hơi nặng (2 chỗ trống)', '我 买 了 花 和 [礼物] 送 给 朋友 ， [可是] 有点儿 重 。', [['礼物', '地铁', '站', '路口'], ['可是', '然后', '或者', '先']], 'Tôi mua hoa và quà tặng bạn, nhưng mà hơi nặng.', '可是 biểu thị ý tương phản "nhưng mà".'),
    ],
    speakingSentences: [
      makeSpeaking('l15-sp1', '先 一直 往 前边 走 ， 到 路口 然后 往 左边 拐 。', 'Trước tiên đi thẳng về phía trước, đến ngã tư rồi rẽ trái.', 'Đọc rõ các từ chỉ hướng 一直 (yìzhí), 路口 (lùkǒu), 拐 (guǎi).'),
      makeSpeaking('l15-sp2', '坐 地铁 很 快 ， 也 很 舒服 。', 'Đi tàu điện ngầm rất nhanh, cũng rất thoải mái.', 'Đọc thanh nhẹ âm 2 của 舒服 (shūfu).'),
      makeSpeaking('l15-sp3', '周末 我 坐 火车 或者 坐 飞机 去 。', 'Cuối tuần tôi đi tàu hỏa hoặc đi máy bay.', 'Phân biệt 火车 (huǒchē) và 汽车 (qìchē).'),
    ],
    readingPassage: makeReading(
      'Hỏi đường ra ga tàu điện ngầm (Hội thoại Bài 15)',
      'dialogue',
      [
        ['A', '请问 ， 地铁 站 离 这儿 远 吗 ？', 'Xin hỏi, ga tàu điện ngầm cách đây có xa không?'],
        ['B', '不 远 ， 大概'.replace('大概', '一 公里 左右') + ' 。 走 路 十 分 钟'.replace('钟', '') + ' 就 到 。', 'Không xa, khoảng 1 km. Đi bộ mười phút là đến.'],
        ['A', '请问 怎么 走 ？', 'Xin hỏi đi như thế nào ạ?'],
        ['B', '先 一直 往 东边 走 ， 过 一 个 大 马路 路口 ， 然后 往 右边 拐 ， 走 两 百 米 就 到 了 。', 'Trước tiên đi thẳng về phía đông, qua một ngã tư đường lớn, sau đó rẽ sang phải, đi bộ 200 mét là đến rồi.'],
        ['A', '谢谢 你 ！ 我 礼物 有点儿 重 ， 我 还是 坐 出租车 吧 ！', 'Cảm ơn bạn! Quà của tôi hơi nặng, tôi vẫn nên đi taxi vậy!'],
      ],
      [
        { id: 'l15-r1', question: 'Ga tàu điện ngầm cách vị trí hiện tại bao xa?', options: ['Khoảng 1 km (一公里左右)', 'Khoảng 5 km', 'Rất xa, phải đi máy bay', 'Ngay đối diện'], answer: 'Khoảng 1 km (一公里左右)', explanation: 'B trả lời: 不远，一公里左右。' },
        { id: 'l15-r2', question: 'Sau khi qua ngã tư đường lớn, cần rẽ hướng nào?', options: ['Rẽ phải rồi đi 200 mét', 'Rẽ trái rồi đi 500 mét', 'Quay lại phía sau', 'Đi thẳng 10 km'], answer: 'Rẽ phải rồi đi 200 mét', explanation: 'B chỉ đường: 然后往右边拐，走两百米就到了。' },
        { id: 'l15-r3', question: 'Cuối cùng người A quyết định đi bằng phương tiện gì và tại sao?', options: ['Đi taxi vì quà hơi nặng', 'Đi xe đạp vì trời mát', 'Đi bộ vì rất gần', 'Đi xe buýt vì rẻ'], answer: 'Đi taxi vì quà hơi nặng', explanation: 'Câu cuối: 我礼物有点儿重，我还是坐出租车吧！' },
      ]
    ),
  }
);

// Write all 15 lesson files
const manifestLessons = [];

for (const spec of LESSONS_SPEC) {
  const padded = String(spec.lessonNumber).padStart(2, '0');
  const id = `lesson-${padded}`;
  const quizQuestions = buildCuratedQuiz(spec.lessonNumber);
  const matchingSets = buildMatchingSets(
    spec.lessonNumber,
    spec.matchTitles[0],
    spec.matchTitles[1]
  );

  const lessonObj = {
    lessonNumber: spec.lessonNumber,
    id,
    title: spec.title,
    subtitle: spec.subtitle,
    grammarHighlights: spec.grammarHighlights,
    quizQuestions,
    sentenceQuestions: spec.sentences,
    matchingSets,
    speakingSentences: spec.speakingSentences,
    readingPassage: spec.readingPassage,
  };

  fs.writeFileSync(
    path.join(lessonsDir, `${id}.json`),
    JSON.stringify(lessonObj, null, 2) + '\n',
    'utf-8'
  );

  const wordCount = vocab.filter((w) => w.lessons.includes(spec.lessonNumber)).length;
  const questionCount =
    quizQuestions.length +
    spec.sentences.length +
    matchingSets.length +
    spec.readingPassage.questions.length;

  manifestLessons.push({
    lessonNumber: spec.lessonNumber,
    id,
    title: spec.title,
    subtitle: spec.subtitle,
    file: `lessons/${id}.json`,
    status: 'ready',
    wordCount,
    questionCount,
  });
}

const manifest = {
  appName: 'ProjectHanzi',
  textbook: 'Luyện nói tiếng Trung Quốc cấp tốc — Tập 1',
  version: '2.0.0',
  maxQuestionsPerLesson: 20,
  repositories: {
    github: 'https://github.com/The-1490/ProjectHanzi-1',
    googleDrive: 'https://drive.google.com/drive/folders/1U6mjIIbo9-iaJBEr8NTAQp00YjO0lhzI?usp=drive_link',
  },
  vocabularyFile: 'vocabulary.json',
  lessons: manifestLessons,
};

fs.writeFileSync(
  path.join(dataDir, 'manifest.json'),
  JSON.stringify(manifest, null, 2) + '\n',
  'utf-8'
);

console.log(`Built all ${LESSONS_SPEC.length} lessons and updated manifest.json!`);
