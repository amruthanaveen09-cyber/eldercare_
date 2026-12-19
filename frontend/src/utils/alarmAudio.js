/**
 * Web Audio API alarm sound synthesizer for ElderCare.
 * Generates clean tones locally without requiring external audio files.
 */
let sharedAudioCtx = null;

function getCtx() {
  if (typeof window === 'undefined') return null;
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioContextClass();
  }
  return sharedAudioCtx;
}

export async function unlockAudioContext() {
  const ctx = getCtx();
  if (!ctx) return false;
  try {
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    // Silent tick to unlock autoplay on iOS/Chrome
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    gain.gain.value = 0.0001;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.03);
    return true;
  } catch {
    return false;
  }
}

function playTone(ctx, freq, startOffset, duration, volume = 0.5, type = 'sine') {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime + startOffset);
  gain.gain.setValueAtTime(0.0001, ctx.currentTime + startOffset);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.001, volume), ctx.currentTime + startOffset + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + startOffset + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(ctx.currentTime + startOffset);
  osc.stop(ctx.currentTime + startOffset + duration + 0.02);
}

export function playAlarmSound(sound = 'gentle_chime', volume = 0.8, isPreAlert = false) {
  const ctx = getCtx();
  if (!ctx || ctx.state === 'suspended') return;
  const vol = Math.max(0.05, Math.min(1, Number(volume) || 0.8)) * (isPreAlert ? 0.45 : 0.75);

  if (sound === 'urgent_beep') {
    playTone(ctx, 880, 0, 0.18, vol, 'square');
    playTone(ctx, 880, 0.25, 0.18, vol, 'square');
    if (!isPreAlert) {
      playTone(ctx, 1046, 0.52, 0.25, vol, 'square');
    }
  } else if (sound === 'soft_bell') {
    playTone(ctx, 659.25, 0, 0.6, vol, 'triangle');
    if (!isPreAlert) {
      playTone(ctx, 523.25, 0.35, 0.7, vol, 'triangle');
    }
  } else {
    // gentle_chime default
    playTone(ctx, 523.25, 0, 0.35, vol, 'sine');
    playTone(ctx, 659.25, 0.2, 0.4, vol, 'sine');
    if (!isPreAlert) {
      playTone(ctx, 783.99, 0.4, 0.55, vol, 'sine');
    }
  }
}
