import fs from 'node:fs';
import path from 'node:path';

const dataDir = path.resolve('public/data');
const manifest = JSON.parse(fs.readFileSync(path.join(dataDir, 'manifest.json'), 'utf-8'));
const vocab = JSON.parse(fs.readFileSync(path.join(dataDir, 'vocabulary.json'), 'utf-8'));

// Build normalized vocabulary set per lesson (handling parenthetical forms like 块（元） -> 块, 元)
function expandHanziVariants(hanzi) {
  const variants = new Set([hanzi]);
  const parenMatch = hanzi.match(/^(.+?)（(.+?)）$/);
  if (parenMatch) {
    variants.add(parenMatch[1]);
    variants.add(parenMatch[2]);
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

  const totalQuestions =
    lesson.quizQuestions.length +
    lesson.sentenceQuestions.length +
    lesson.matchingSets.length;

  if (totalQuestions > manifest.maxQuestionsPerLesson) {
    console.error(
      `Lesson ${maxLesson} exceeds max questions (${totalQuestions} > ${manifest.maxQuestionsPerLesson})`
    );
    errors++;
  }

  for (const sq of lesson.sentenceQuestions) {
    for (const seg of sq.segments) {
      if (punctRegex.test(seg.hanzi)) continue;
      if (!allowedUpToLesson.has(seg.hanzi)) {
        console.error(
          `[Lesson ${maxLesson} ${sq.id}] Segment "${seg.hanzi}" is NOT in vocabulary for Lessons 1..${maxLesson}`
        );
        errors++;
      }
    }
    for (const opt of sq.options) {
      if (!allowedUpToLesson.has(opt.hanzi)) {
        console.error(
          `[Lesson ${maxLesson} ${sq.id}] Option "${opt.hanzi}" is NOT in vocabulary for Lessons 1..${maxLesson}`
        );
        errors++;
      }
    }
  }

  for (const ms of lesson.matchingSets) {
    for (const pair of ms.pairs) {
      if (!allowedUpToLesson.has(pair.hanzi)) {
        console.error(
          `[Lesson ${maxLesson} ${ms.id}] Matching word "${pair.hanzi}" is NOT in vocabulary for Lessons 1..${maxLesson}`
        );
        errors++;
      }
    }
  }

  console.log(
    `OK Lesson ${maxLesson}: ${lesson.quizQuestions.length} quiz + ${lesson.sentenceQuestions.length} sentence + ${lesson.matchingSets.length} matching = ${totalQuestions} questions (<= ${manifest.maxQuestionsPerLesson})`
  );
}

if (errors > 0) {
  console.error(`Validation failed with ${errors} error(s).`);
  process.exit(1);
}
console.log('All lessons strictly validated against vocabulary table!');
