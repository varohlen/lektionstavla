import { getNoiseLevel } from "$lib/board";

const INTERVAL_MS = 100;

export type Microphone = { stop: () => void };

/**
 * Listens to how loud it is, without recording: every piece of sound is
 * replaced by the next one. `onEnd` runs if the microphone disappears, for
 * example when it is unplugged. Rejects if the browser or the user says no.
 */
export async function startMicrophone(
  onLevel: (level: number) => void,
  onEnd: () => void,
): Promise<Microphone> {
  const stream = await navigator.mediaDevices.getUserMedia({
    // These even out the volume, which is what should be measured.
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
  });
  const context = new AudioContext();
  const analyser = context.createAnalyser();
  const samples = new Float32Array(analyser.fftSize);
  context.createMediaStreamSource(stream).connect(analyser);

  const interval = setInterval(() => {
    analyser.getFloatTimeDomainData(samples);
    onLevel(getNoiseLevel(samples));
  }, INTERVAL_MS);

  function stop() {
    clearInterval(interval);
    for (const track of stream.getTracks()) track.stop();
    if (context.state !== "closed") void context.close();
  }

  stream.getAudioTracks()[0]?.addEventListener("ended", () => {
    stop();
    onEnd();
  });

  return { stop };
}
