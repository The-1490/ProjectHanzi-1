import { getDefaultDataBaseUrl } from '../services/dataProvider';

let audioBaseUrl = getDefaultDataBaseUrl();
let audioIndex: Record<string, string> = {};
let audioIndexLoadedFor = '';
let activeAudio: HTMLAudioElement | null = null;
let cachedVoices: SpeechSynthesisVoice[] = [];
let sequenceToken = 0;

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  const refreshVoices = () => {
    cachedVoices = window.speechSynthesis.getVoices();
  };
  refreshVoices();
  window.speechSynthesis.addEventListener?.('voiceschanged', refreshVoices);
}

export function cleanChineseForSpeech(text: string): string {
  return text.replace(/（.*?）/g, '').replace(/——/g, '，').replace(/……/g, '，').trim();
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

export function stopChineseSpeech(): void {
  sequenceToken++;
  if (activeAudio) {
    activeAudio.pause();
    activeAudio.currentTime = 0;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

function playAudioUrl(url: string, rate = 1): Promise<void> {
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
    audio.playbackRate = rate;
    const playPromise = audio.play();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise.catch((err) => {
        cleanup();
        reject(err);
      });
    }
  });
}

function speakWithWebSpeech(cleanText: string, rate = 0.88): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      resolve();
      return;
    }
    const synth = window.speechSynthesis;

    const triggerSpeak = () => {
      const utterance = new SpeechSynthesisUtterance(cleanText);
      utterance.lang = 'zh-CN';
      utterance.rate = rate;
      utterance.onend = () => resolve();
      utterance.onerror = () => resolve();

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

    if (synth.speaking || synth.pending) {
      synth.cancel();
      window.setTimeout(triggerSpeak, 60);
    } else {
      triggerSpeak();
    }
  });
}

function getCandidateUrls(cleanText: string): string[] {
  const candidateUrls: string[] = [];
  const localFile = audioIndex[cleanText];
  if (localFile) {
    candidateUrls.push(`${audioBaseUrl}/audio/${localFile}`);
  }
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
  return candidateUrls;
}

export function speakChinese(text: string, options?: { rate?: number }): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  const cleanText = cleanChineseForSpeech(text);
  if (!cleanText) return Promise.resolve();

  sequenceToken++;
  const rate = options?.rate ?? 1;

  if ('speechSynthesis' in window && window.speechSynthesis.speaking) {
    window.speechSynthesis.cancel();
  }

  const candidateUrls = getCandidateUrls(cleanText);

  return new Promise((resolve) => {
    const tryNext = (idx: number) => {
      if (idx >= candidateUrls.length) {
        speakWithWebSpeech(cleanText, Math.min(rate, 0.92)).then(resolve);
        return;
      }
      playAudioUrl(candidateUrls[idx], rate)
        .then(resolve)
        .catch(() => tryNext(idx + 1));
    };
    tryNext(0);
  });
}

export async function speakChineseSequence(
  texts: string[],
  options?: { rate?: number; onLineStart?: (index: number) => void; onDone?: () => void }
): Promise<void> {
  const myToken = ++sequenceToken;
  const rate = options?.rate ?? 1;

  for (let i = 0; i < texts.length; i++) {
    if (sequenceToken !== myToken) return;
    const cleanText = cleanChineseForSpeech(texts[i]);
    if (!cleanText) continue;
    options?.onLineStart?.(i);
    const candidateUrls = getCandidateUrls(cleanText);
    await new Promise<void>((resolve) => {
      const tryNext = (idx: number) => {
        if (sequenceToken !== myToken) {
          resolve();
          return;
        }
        if (idx >= candidateUrls.length) {
          speakWithWebSpeech(cleanText, Math.min(rate, 0.92)).then(resolve);
          return;
        }
        playAudioUrl(candidateUrls[idx], rate)
          .then(resolve)
          .catch(() => tryNext(idx + 1));
      };
      tryNext(0);
    });
    if (sequenceToken !== myToken) return;
    await new Promise((r) => window.setTimeout(r, 260));
  }

  if (sequenceToken === myToken) {
    options?.onDone?.();
  }
}

export function normalizeAnswerInput(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}
