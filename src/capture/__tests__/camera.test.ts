// @vitest-environment node
import { describe, it, expect, vi } from 'vitest';
import { openCamera, stopStream, cameraFailureReason, CameraError, CAMERA_CONSTRAINTS } from '../camera.js';

/** A fake stream with trackable stop() calls. getUserMedia is mocked: real cameras cannot run in unit tests. */
function fakeStream(trackCount = 2) {
  const stops = Array.from({ length: trackCount }, () => vi.fn());
  const stream = { getTracks: () => stops.map(stop => ({ stop })) } as unknown as MediaStream;
  return { stream, stops };
}

function domError(name: string): Error {
  const e = new Error(name);
  e.name = name;
  return e;
}

describe('openCamera', () => {
  it('asks for the rear camera, no microphone, and returns the stream', async () => {
    const { stream } = fakeStream();
    const getUserMedia = vi.fn().mockResolvedValue(stream);

    await expect(openCamera({ getUserMedia })).resolves.toBe(stream);

    expect(getUserMedia).toHaveBeenCalledTimes(1);
    const constraints = getUserMedia.mock.calls[0][0] as MediaStreamConstraints;
    expect(constraints.audio).toBe(false);
    expect(constraints.video).toMatchObject({ facingMode: { ideal: 'environment' } });
    expect(constraints).toEqual(CAMERA_CONSTRAINTS);
  });

  it('reports a blocked camera when permission is denied', async () => {
    for (const name of ['NotAllowedError', 'SecurityError', 'PermissionDeniedError']) {
      const getUserMedia = vi.fn().mockRejectedValue(domError(name));
      await expect(openCamera({ getUserMedia })).rejects.toMatchObject({ name: 'CameraError', reason: 'blocked' });
    }
  });

  it('reports an unavailable camera when there is none', async () => {
    const getUserMedia = vi.fn().mockRejectedValue(domError('NotFoundError'));
    await expect(openCamera({ getUserMedia })).rejects.toMatchObject({ reason: 'unavailable' });
  });

  it('reports unavailable when mediaDevices is missing (for example a page not served over https)', async () => {
    await expect(openCamera(undefined as never)).rejects.toMatchObject({ reason: 'unavailable' });
    await expect(openCamera({} as never)).rejects.toBeInstanceOf(CameraError);
    await expect(openCamera({} as never)).rejects.toMatchObject({ reason: 'unavailable' });
  });

  it('reports a general failure for other errors, for example a camera already in use', async () => {
    const getUserMedia = vi.fn().mockRejectedValue(domError('NotReadableError'));
    await expect(openCamera({ getUserMedia })).rejects.toMatchObject({ reason: 'failed' });
  });
});

describe('cameraFailureReason', () => {
  it('maps error names and tolerates odd values', () => {
    expect(cameraFailureReason(domError('NotAllowedError'))).toBe('blocked');
    expect(cameraFailureReason(domError('NotFoundError'))).toBe('unavailable');
    expect(cameraFailureReason(domError('AbortError'))).toBe('failed');
    expect(cameraFailureReason(null)).toBe('failed');
    expect(cameraFailureReason('nope')).toBe('failed');
  });
});

describe('stopStream', () => {
  it('stops every track', () => {
    const { stream, stops } = fakeStream(3);
    stopStream(stream);
    for (const stop of stops) expect(stop).toHaveBeenCalledTimes(1);
  });

  it('is safe on null, undefined and a track that throws', () => {
    expect(() => stopStream(null)).not.toThrow();
    expect(() => stopStream(undefined)).not.toThrow();
    const good = vi.fn();
    const stream = {
      getTracks: () => [
        { stop: () => { throw new Error('already gone'); } },
        { stop: good },
      ],
    } as unknown as MediaStream;
    expect(() => stopStream(stream)).not.toThrow();
    expect(good).toHaveBeenCalledTimes(1);
  });
});
