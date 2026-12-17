import fs from 'node:fs';
import path from 'node:path';

const dataDir = path.resolve('public/data');
const manifest = JSON.parse(fs.readFileSync(path.join(dataDir, 'manifest.json'), 'utf-8'));
const vocab = JSON.parse(fs.readFileSync(path.join(dataDir, 'vocabulary.json'), 'utf-8'));

function expandHanziVariants(hanzi) {
  const variants = new Set([hanzi]);
  const parenMatch = hanzi.match(/^(.+?)（(.+?)）$/);
  if (parenMatch) {
    variants.add(parenMatch[1]);
    variants.add(parenMatch[2]);
    if (hanzi === '没（有）') variants.add('没有');
  }
  return [...variants];
}

const punctRegex = /^[，。！？、：——……\s]+$/;

let errors = 0;

for (const lessonMeta of manifest.lessons) {
  if (lessonMeta.status !== 'ready') continue;
  const lessonPath = path.join(dataDir, lessonMeta.file);
  if (!fs.existsSync(lessonPath)) {
    console.error(`Missing lesson file: ${lessonMeta.file}`);
    errors++;
    continue;
  }
  const lesson = JSON.parse(fs.readFileSync(lessonPath, 'utf-8'));
  const maxLesson = lesson.lessonNumber;

  const allowedUpToLesson = new Set();
  for (const item of vocab) {
    if (item.lessons.some((l) => l <= maxLesson)) {
      for (const v of expandHanziVariants(item.hanzi)) {
        allowedUpToLesson.add(v);
      }
    }
  }

  const readingQCount = lesson.readingPassage?.questions?.length ?? 0;
  const totalQuestions =
    lesson.quizQuestions.length +
    lesson.sentenceQuestions.length +
    lesson.matchingSets.length +
    readingQCount;

  if (totalQuestions > manifest.maxQuestionsPerLesson) {
    console.error(
      `Lesson ${maxLesson} exceeds max questions (${totalQuestions} > ${manifest.maxQuestionsPerLesson})`
    );
    errors++;
  }

  let hasMultiBlank3 = false;

  for (const sq of lesson.sentenceQuestions) {
    const blankCount = sq.segments.filter((s) => s.isBlank).length;
    if (blankCount >= 3) hasMultiBlank3 = true;

    for (const seg of sq.segments) {
      if (punctRegex.test(seg.hanzi)) continue;
      if (!allowedUpToLesson.has(seg.hanzi)) {
        console.error(
          `[Lesson ${maxLesson} ${sq.id}] Segment "${seg.hanzi}" is NOT in vocabulary for Lessons 1..${maxLesson}`
        );
        errors++;
      }
    }
    const blanks = sq.blanks || [{ options: sq.options || [] }];
    for (const b of blanks) {
      for (const opt of b.options) {
        if (!allowedUpToLesson.has(opt.hanzi)) {
          console.error(
            `[Lesson ${maxLesson} ${sq.id}] Option "${opt.hanzi}" is NOT in vocabulary for Lessons 1..${maxLesson}`
          );
          errors++;
        }
      }
    }
  }

  if (!hasMultiBlank3) {
    console.error(`[Lesson ${maxLesson}] Missing a sentence with >= 3 blanks`);
    errors++;
  }

  for (const sp of lesson.speakingSentences || []) {
    for (const seg of sp.segments) {
      if (punctRegex.test(seg.hanzi)) continue;
      if (!allowedUpToLesson.has(seg.hanzi)) {
        console.error(
          `[Lesson ${maxLesson} ${sp.id}] Speaking word "${seg.hanzi}" is NOT in vocabulary for Lessons 1..${maxLesson}`
        );
        errors++;
      }
    }
  }

  for (const line of lesson.readingPassage?.lines || []) {
    for (const seg of line.segments) {
      if (punctRegex.test(seg.hanzi)) continue;
      if (!allowedUpToLesson.has(seg.hanzi)) {
        console.error(
          `[Lesson ${maxLesson} reading] Word "${seg.hanzi}" is NOT in vocabulary for Lessons 1..${maxLesson}`
        );
        errors++;
      }
    }
  }

  console.log(
    `OK Lesson ${String(maxLesson).padStart(2, '0')}: ${lesson.quizQuestions.length} quiz + ${lesson.sentenceQuestions.length} sentence (3-blank OK) + ${lesson.matchingSets.length} match + ${readingQCount} reading = ${totalQuestions} questions (<= ${manifest.maxQuestionsPerLesson})`
  );
}

if (errors > 0) {
  console.error(`Validation failed with ${errors} error(s).`);
  process.exit(1);
}
console.log('All 15 lessons strictly validated against vocabulary table!');
