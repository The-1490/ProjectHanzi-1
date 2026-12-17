import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const dataDir = path.resolve('public/data');
const audioDir = path.join(dataDir, 'audio');
fs.mkdirSync(audioDir, { recursive: true });

const manifest = JSON.parse(fs.readFileSync(path.join(dataDir, 'manifest.json'), 'utf-8'));
const vocab = JSON.parse(fs.readFileSync(path.join(dataDir, 'vocabulary.json'), 'utf-8'));

function cleanForSpeech(text) {
  return text.replace(/（.*?）/g, '').replace(/——/g, '，').replace(/……/g, '，').trim();
}

function hashText(text) {
  return crypto.createHash('sha1').update(text).digest('hex').slice(0, 12);
}

const readyLessonNumbers = new Set(
  manifest.lessons.filter((l) => l.status === 'ready').map((l) => l.lessonNumber)
);

const textSet = new Set();

for (const item of vocab) {
  if (item.lessons.some((l) => readyLessonNumbers.has(l))) {
    const cleaned = cleanForSpeech(item.hanzi);
    if (cleaned) textSet.add(cleaned);
  }
}

for (const lessonMeta of manifest.lessons) {
  if (lessonMeta.status !== 'ready') continue;
  const lesson = JSON.parse(fs.readFileSync(path.join(dataDir, lessonMeta.file), 'utf-8'));

  for (const sq of lesson.sentenceQuestions || []) {
    const sentence = cleanForSpeech(sq.segments.map((s) => s.hanzi).join(''));
    if (sentence) textSet.add(sentence);
  }
  for (const sp of lesson.speakingSentences || []) {
    const sentence = cleanForSpeech(sp.segments.map((s) => s.hanzi).join(''));
    if (sentence) textSet.add(sentence);
  }
  for (const line of lesson.readingPassage?.lines || []) {
    const sentence = cleanForSpeech(line.segments.map((s) => s.hanzi).join(''));
    if (sentence) textSet.add(sentence);
  }
}

const texts = [...textSet];
console.log(`Preparing audio for ${texts.length} Chinese words, sentences, and reading lines...`);

async function fetchMp3(text) {
  const url = `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=zh-CN&q=${encodeURIComponent(
    text
  )}`;
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 256) throw new Error(`Empty audio (${buf.length} bytes)`);
  return buf;
}

const audioMap = {};
let downloaded = 0;
let skipped = 0;
let failed = 0;

const CONCURRENCY = 20;
let cursor = 0;

async function worker() {
  while (cursor < texts.length) {
    const index = cursor++;
    const text = texts[index];
    const filename = `${hashText(text)}.mp3`;
    const filePath = path.join(audioDir, filename);

    if (fs.existsSync(filePath) && fs.statSync(filePath).size > 256) {
      audioMap[text] = filename;
      skipped++;
      continue;
    }

    try {
      const buf = await fetchMp3(text);
      fs.writeFileSync(filePath, buf);
      audioMap[text] = filename;
      downloaded++;
    } catch {
      failed++;
    }
  }
}

await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));

fs.writeFileSync(
  path.join(audioDir, 'index.json'),
  JSON.stringify(audioMap, null, 2) + '\n',
  'utf-8'
);

console.log(
  `Audio complete: ${downloaded} downloaded, ${skipped} cached, ${failed} failed. Total indexed: ${Object.keys(audioMap).length}.`
);
