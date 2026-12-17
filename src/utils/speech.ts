import { getDefaultDataBaseUrl } from '../services/dataProvider';

let audioBaseUrl = getDefaultDataBaseUrl();
let audioIndex: Record<string, string> = {};
let audioIndexLoadedFor = '';
let activeAudio: HTMLAudioElement | null = null;
let cachedVoices: SpeechSynthesisVoice[] = [];

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  const refreshVoices = () => {
    cachedVoices = window.speechSynthesis.getVoices();
  };
  refreshVoices();
  window.speechSynthesis.addEventListener?.('voiceschanged', refreshVoices);
}

export function cleanChineseForSpeech(text: string): string {
  return text.replace(/（.*?）/g, '').replace(/——/g, '，').trim();
}

export async function preloadAudioIndex(baseUrl: string): Promise<void> {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  audioBaseUrl = cleanBase;
  if (audioIndexLoadedFor === cleanBase) return;
  try {
    const res = await fetch(`${cleanBase}/audio/index.json`, { cache: 'no-cache' });
    if (res.ok) {
      audioIndex = (await res.json()) as Record<string, string>;
      audioIndexLoadedFor = cleanBase;
    }
  } catch {
    // Fallback tiers remain available if local audio index is absent
  }
}

export function isChineseSpeechSupported(): boolean {
  return typeof window !== 'undefined';
}

function getAudioElement(): HTMLAudioElement {
  if (!activeAudio) {
    activeAudio = new Audio();
    activeAudio.preload = 'auto';
  }
  return activeAudio;
}

function playAudioUrl(url: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const audio = getAudioElement();
    audio.pause();
    audio.currentTime = 0;

    const cleanup = () => {
      audio.onended = null;
      audio.onerror = null;
    };

    audio.onended = () => {
      cleanup();
      resolve();
    };
    audio.onerror = () => {
      cleanup();
      reject(new Error(`Audio playback error for ${url}`));
    };

    audio.src = url;
    const playPromise = audio.play();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise.catch((err) => {
        cleanup();
        reject(err);
      });
    }
  });
}

function speakWithWebSpeech(cleanText: string): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  const synth = window.speechSynthesis;

  const triggerSpeak = () => {
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = 'zh-CN';
    utterance.rate = 0.88;

    const voices = cachedVoices.length > 0 ? cachedVoices : synth.getVoices();
    const zhVoice =
      voices.find((v) => v.lang.toLowerCase() === 'zh-cn') ||
      voices.find((v) => v.lang.toLowerCase().startsWith('zh'));
    if (zhVoice) {
      utterance.voice = zhVoice;
    }

    synth.resume();
    synth.speak(utterance);
  };

  // Avoid Chromium bug where cancel() + synchronous speak() silently drops the utterance
  if (synth.speaking || synth.pending) {
    synth.cancel();
    window.setTimeout(triggerSpeak, 60);
  } else {
    triggerSpeak();
  }
}

export function speakChinese(text: string): void {
  if (typeof window === 'undefined') return;
  const cleanText = cleanChineseForSpeech(text);
  if (!cleanText) return;

  // Cancel any ongoing Web Speech utterance
  if ('speechSynthesis' in window && window.speechSynthesis.speaking) {
    window.speechSynthesis.cancel();
  }

  const candidateUrls: string[] = [];

  // Tier 1: Local bundled MP3 in public/data/audio/ (works offline, in preview iframe, and on GitHub Pages)
  const localFile = audioIndex[cleanText];
  if (localFile) {
    candidateUrls.push(`${audioBaseUrl}/audio/${localFile}`);
  }

  // Tier 2: Online Mandarin MP3 fallback (for Lesson 6–15 words or newly imported JSON lessons)
  candidateUrls.push(
    `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=zh-CN&q=${encodeURIComponent(
      cleanText
    )}`
  );
  if (cleanText.length <= 6 && !/[，。！？、]/.test(cleanText)) {
    candidateUrls.push(
      `https://dict.youdao.com/dictvoice?audio=${encodeURIComponent(cleanText)}&le=zh`
    );
  }

  // Start playing synchronously within the user click gesture to satisfy iframe/browser autoplay policies
  const tryNext = (idx: number) => {
    if (idx >= candidateUrls.length) {
      speakWithWebSpeech(cleanText);
      return;
    }
    playAudioUrl(candidateUrls[idx]).catch(() => {
      tryNext(idx + 1);
    });
  };

  tryNext(0);
}

/**
 * Chuẩn hóa chuỗi người dùng nhập để so sánh linh hoạt với Hán tự hoặc Pinyin (có dấu hoặc không dấu).
 */
export function normalizeAnswerInput(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}
