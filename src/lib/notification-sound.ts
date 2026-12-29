let audioContext: AudioContext | null = null;
let unlockListenersInstalled = false;
let missingAudioWarningShown = false;

function getAudioContext() {
  if (audioContext) return audioContext;

  const AudioContextConstructor =
    window.AudioContext ??
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

  if (!AudioContextConstructor) {
    if (!missingAudioWarningShown) {
      console.warn("Web Audio is unavailable; notification sounds are disabled in this browser.");
      missingAudioWarningShown = true;
    }
    return null;
  }

  audioContext = new AudioContextConstructor();
  return audioContext;
}

function unlockAudio() {
  const context = getAudioContext();
  if (context?.state === "suspended") {
    void context.resume().catch((error: unknown) => {
      console.warn("Unable to enable notification sounds.", error);
    });
  }
}

export function installNotificationSoundUnlock() {
  if (unlockListenersInstalled || typeof window === "undefined") return () => {};
  unlockListenersInstalled = true;

  window.addEventListener("pointerdown", unlockAudio, { passive: true });
  window.addEventListener("touchstart", unlockAudio, { passive: true });
  window.addEventListener("keydown", unlockAudio);

  return () => {
    window.removeEventListener("pointerdown", unlockAudio);
    window.removeEventListener("touchstart", unlockAudio);
    window.removeEventListener("keydown", unlockAudio);
    unlockListenersInstalled = false;
  };
}

export function playNotificationSound() {
  if (typeof window === "undefined") return;
  const context = getAudioContext();
  if (!context || context.state !== "running") return;

  const playChime = () => {
    const startAt = context.currentTime + 0.02;
    [880, 1174].forEach((frequency, index) => {
      const start = startAt + index * 0.16;
      const oscillator = context.createOscillator();
      const volume = context.createGain();

      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(frequency, start);
      volume.gain.setValueAtTime(0.0001, start);
      volume.gain.exponentialRampToValueAtTime(0.16, start + 0.02);
      volume.gain.exponentialRampToValueAtTime(0.0001, start + 0.32);
      oscillator.connect(volume);
      volume.connect(context.destination);
      oscillator.start(start);
      oscillator.stop(start + 0.33);
    });
  };

  playChime();
}
