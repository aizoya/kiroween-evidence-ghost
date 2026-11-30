/**
 * Camera access. Nothing here uploads anything: frames stay in the page.
 * `media` is injectable so tests can fake getUserMedia.
 */

export type CameraFailure = 'blocked' | 'unavailable' | 'failed';

export class CameraError extends Error {
  readonly reason: CameraFailure;
  constructor(reason: CameraFailure, cause?: unknown) {
    super(`Camera ${reason}`);
    this.name = 'CameraError';
    this.reason = reason;
    if (cause !== undefined) (this as { cause?: unknown }).cause = cause;
  }
}

export interface MediaDevicesLike {
  getUserMedia(constraints: MediaStreamConstraints): Promise<MediaStream>;
}

/** Rear camera if there is one, no microphone. `ideal` so desktops without a rear camera still work. */
export const CAMERA_CONSTRAINTS: MediaStreamConstraints = {
  video: {
    facingMode: { ideal: 'environment' },
    width: { ideal: 1920 },
    height: { ideal: 1080 },
  },
  audio: false,
};

/** Map a getUserMedia error to a reason the UI can explain in one line. */
export function cameraFailureReason(error: unknown): CameraFailure {
  const name = (error as { name?: string } | null)?.name ?? '';
  if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError') {
    return 'blocked';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') return 'unavailable';
  return 'failed';
}

function defaultMediaDevices(): MediaDevicesLike | undefined {
  return typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;
}

/**
 * Open the camera. Rejects with a CameraError. `navigator.mediaDevices` is
 * missing on pages that are not served over https or from localhost, which
 * counts as unavailable.
 */
export async function openCamera(media: MediaDevicesLike | undefined = defaultMediaDevices()): Promise<MediaStream> {
  if (!media || typeof media.getUserMedia !== 'function') throw new CameraError('unavailable');
  try {
    return await media.getUserMedia(CAMERA_CONSTRAINTS);
  } catch (error) {
    throw new CameraError(cameraFailureReason(error), error);
  }
}

/** Stop every track so the camera light goes off. Safe on null and on tracks that throw. */
export function stopStream(stream: MediaStream | null | undefined): void {
  if (!stream) return;
  for (const track of stream.getTracks()) {
    try {
      track.stop();
    } catch {
      // A track that cannot be stopped is already gone.
    }
  }
}
