import { describe, it, expect, vi, afterEach } from 'vitest';
import { pageAddedFeedback, resetFeedbackForTests, unlockFeedbackSound } from '../feedback.js';

afterEach(() => {
  resetFeedbackForTests();
  delete (globalThis as { AudioContext?: unknown }).AudioContext;
});

function fakeAudio(state: 'running' | 'suspended') {
  const started: number[] = [];
  const resume = vi.fn(async () => undefined);
  class FakeContext {
    state = state;
    currentTime = 1;
    destination = {};
    resume = resume;
    createOscillator() {
      return { type: '', frequency: { value: 0 }, connect: (n: unknown) => n, start: (t: number) => started.push(t), stop: () => undefined };
    }
    createGain() {
      return { gain: { value: 0 }, connect: (n: unknown) => n };
    }
  }
  (globalThis as { AudioContext?: unknown }).AudioContext = FakeContext;
  return { started, resume };
}

describe('page-added feedback', () => {
  it('plays a click once the sound was unlocked by a tap', () => {
    const { started } = fakeAudio('running');
    unlockFeedbackSound();
    pageAddedFeedback();
    expect(started).toEqual([1]);
  });

  it('does not play before the sound was unlocked', () => {
    const { started } = fakeAudio('running');
    pageAddedFeedback();
    expect(started).toEqual([]);
  });

  it('resumes a suspended context on the tap, and stays silent while it is still suspended', () => {
    const { started, resume } = fakeAudio('suspended');
    unlockFeedbackSound();
    expect(resume).toHaveBeenCalled();
    pageAddedFeedback();
    expect(started).toEqual([]);
  });

  it('does nothing and throws nothing with no audio at all and a vibrate that throws', () => {
    Object.defineProperty(navigator, 'vibrate', { value: () => { throw new Error('blocked'); }, configurable: true });
    expect(() => {
      unlockFeedbackSound();
      pageAddedFeedback();
    }).not.toThrow();
  });
});
