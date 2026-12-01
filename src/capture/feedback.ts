/**
 * A short click and a short buzz when a page is added (Task 10 E1: on a phone, nothing told the
 * person a photo had been added). Both are best effort: when audio is blocked, missing or muted, or
 * the device cannot vibrate, nothing happens and nothing fails. The words "Page N added" on the
 * screen and in the live region are the signal that always works.
 */
type AudioCtor = new () => AudioContext;

let context: AudioContext | null = null;

function audioCtor(): AudioCtor | null {
  const g = globalThis as unknown as { AudioContext?: AudioCtor; webkitAudioContext?: AudioCtor };
  return g.AudioContext ?? g.webkitAudioContext ?? null;
}

/**
 * Call from the tap that opens the camera: browsers only let audio start from a user gesture,
 * so the context is created (or resumed) here and reused for the click later.
 */
export function unlockFeedbackSound(): void {
  try {
    const Ctor = audioCtor();
    if (!Ctor) return;
    context ??= new Ctor();
    if (context.state === 'suspended') void context.resume().catch(() => undefined);
  } catch {
    context = null;
  }
}

/** A 60 ms click at low volume, and a 30 ms vibration where the device has one. */
export function pageAddedFeedback(): void {
  try {
    const nav = globalThis.navigator as Navigator | undefined;
    if (nav && typeof nav.vibrate === 'function') nav.vibrate(30);
  } catch {
    /* some browsers throw when vibration is not allowed */
  }
  try {
    if (!context || context.state !== 'running') return;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = 'sine';
    osc.frequency.value = 880;
    gain.gain.value = 0.06;
    osc.connect(gain).connect(context.destination);
    const now = context.currentTime;
    osc.start(now);
    osc.stop(now + 0.06);
  } catch {
    /* audio failed: the on-screen message is still there */
  }
}

/** For tests only. */
export function resetFeedbackForTests(): void {
  context = null;
}
