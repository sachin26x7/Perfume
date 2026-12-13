let sharedCtx: AudioContext | null = null;

export function playSoftSpraySound(): void {
  if (typeof window === "undefined") return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as Window & { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    if (!sharedCtx) {
      sharedCtx = new AudioCtx();
    }
    if (sharedCtx.state === "suspended") {
      void sharedCtx.resume();
    }

    const duration = 0.22;
    const sampleRate = sharedCtx.sampleRate;
    const frameCount = Math.floor(sampleRate * duration);
    const buffer = sharedCtx.createBuffer(1, frameCount, sampleRate);
    const data = buffer.getChannelData(0);

    for (let i = 0; i < frameCount; i += 1) {
      const t = i / frameCount;
      const envelope = Math.sin(Math.min(1, t / 0.12) * (Math.PI / 2)) * Math.pow(1 - t, 2.1);
      data[i] = (Math.random() * 2 - 1) * envelope;
    }

    const source = sharedCtx.createBufferSource();
    source.buffer = buffer;

    const filter = sharedCtx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 3400;
    filter.Q.value = 0.85;

    const gain = sharedCtx.createGain();
    gain.gain.value = 0.09;

    source.connect(filter);
    filter.connect(gain);
    gain.connect(sharedCtx.destination);

    source.start();
  } catch {
    // Ignore audio context restrictions gracefully
  }
}
