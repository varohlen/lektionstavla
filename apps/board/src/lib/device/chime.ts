/**
 * The sound when a timer finishes. Generated in the browser, so there is no
 * audio file to load.
 */
let context: AudioContext | null = null;

/** Browsers only allow sound after a click or key press. Call this from one. */
export function unlockAudio() {
  try {
    context ??= new AudioContext();
    if (context.state === "suspended") void context.resume().catch(() => {});
  } catch (error) {
    console.warn("Audio is not available", error);
  }
}

const NOTES_HZ = [659.25, 830.61, 987.77];
const NOTE_INTERVAL_S = 0.18;
const ROUND_INTERVAL_S = 1.1;
const ROUNDS = 3;

export function playChime(volume: number) {
  unlockAudio();
  if (!context || volume <= 0) return;

  const master = context.createGain();
  // Hearing is not linear, so squaring makes the slider feel even.
  master.gain.value = Math.min(1, volume) ** 2 * 0.6;
  master.connect(context.destination);

  for (let round = 0; round < ROUNDS; round += 1) {
    for (const [index, frequency] of NOTES_HZ.entries()) {
      const start = context.currentTime + round * ROUND_INTERVAL_S + index * NOTE_INTERVAL_S;
      const oscillator = context.createOscillator();
      const envelope = context.createGain();

      oscillator.type = "triangle";
      oscillator.frequency.value = frequency;
      envelope.gain.setValueAtTime(0, start);
      envelope.gain.linearRampToValueAtTime(1, start + 0.015);
      envelope.gain.exponentialRampToValueAtTime(0.001, start + 0.8);
      oscillator.connect(envelope).connect(master);
      oscillator.start(start);
      oscillator.stop(start + 0.85);
    }
  }
}
