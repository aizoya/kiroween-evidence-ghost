import React, { useEffect, useRef, useState } from 'react';
import { openCamera, stopStream, CameraError, type CameraFailure } from '../../capture/camera.js';
import { frameToBlob } from '../../capture/frame.js';
import styles from './Capture.module.css';

export interface CameraLabels {
  region: string;
  video: string;
  capture: string;
  done: string;
  starting: string;
}

interface Props {
  labels: CameraLabels;
  /** Called with one JPEG per press of Capture. The camera stays open for the next page. */
  onCapture: (photo: Blob) => void;
  /** The user is finished. The stream has been stopped. */
  onDone: () => void;
  /** The camera could not start, or stopped working. The stream has been stopped. */
  onFailure: (reason: CameraFailure) => void;
}

/**
 * Live camera view with a Capture button. The stream is stopped on Done, when the
 * view closes, and when the component unmounts. Frames never leave the page.
 */
export function CameraCapture({ labels, onCapture, onDone, onFailure }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const failureRef = useRef(onFailure);
  failureRef.current = onFailure;
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    openCamera()
      .then(stream => {
        if (cancelled) {
          stopStream(stream);
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          // play() is missing or rejects in some environments; the stream still attaches.
          Promise.resolve(video.play?.()).catch(() => undefined);
        }
        setReady(true);
      })
      .catch(error => {
        if (!cancelled) failureRef.current(error instanceof CameraError ? error.reason : 'failed');
      });
    return () => {
      cancelled = true;
      stopStream(streamRef.current);
      streamRef.current = null;
    };
  }, []);

  const handleCapture = async () => {
    const video = videoRef.current;
    if (!video) return;
    try {
      onCapture(await frameToBlob(video));
    } catch {
      stopStream(streamRef.current);
      streamRef.current = null;
      failureRef.current('failed');
    }
  };

  const handleDone = () => {
    stopStream(streamRef.current);
    streamRef.current = null;
    onDone();
  };

  return (
    <section
      className={styles.camera}
      aria-label={labels.region}
      onKeyDown={e => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          handleDone();
        }
      }}
    >
      <video
        ref={videoRef}
        className={styles.cameraVideo}
        autoPlay
        playsInline
        muted
        aria-label={labels.video}
      />
      {!ready && <p className={styles.cameraStarting}>{labels.starting}</p>}
      <div className={styles.cameraActions}>
        <button type="button" className={`${styles.button} ${styles.primary}`} onClick={handleCapture} disabled={!ready}>
          {labels.capture}
        </button>
        <button type="button" className={styles.button} onClick={handleDone}>
          {labels.done}
        </button>
      </div>
    </section>
  );
}
