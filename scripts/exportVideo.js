/**
 * exportVideo.js
 *
 * In-browser video export for the Stranger Things Intro Creator.
 * Replaces the old paid remote render API (upsidedown.kassellabs.io + Stripe).
 *
 * Strategy — feature detection, never user-agent sniffing:
 *
 * 1. html2canvas DOM snapshots + canvas.captureStream() → WebM
 *    Captures the actual rendered intro DOM (pixel-perfect match to what
 *    the user sees) frame by frame.
 * 2. Background music (assets/music.mp3) is mixed in via Web Audio API
 *    createMediaStreamDestination() and combined with the video track.
 * 3. Progress is reported via an onProgress callback for a SweetAlert2 modal.
 *
 * No server, no queue, no payment — the video is encoded entirely in the
 * browser with sound.
 */

import html2canvas from 'html2canvas';
import musicPath from '../assets/music.mp3';
import * as Sentry from '@sentry/browser';

const CANVAS_WIDTH = 1920;
const CANVAS_HEIGHT = 1080;
const TARGET_FPS = 24;
export const DEFAULT_DURATION_MS = 150000; // ~2 min 30 s full intro sequence

const COLOR_BG = '#000000';

// ---------------------------------------------------------------------------
// Feature detection
// ---------------------------------------------------------------------------

export const hasMediaRecorder = () =>
  typeof MediaRecorder !== 'undefined' &&
  typeof HTMLCanvasElement !== 'undefined' &&
  typeof HTMLCanvasElement.prototype.captureStream !== 'undefined';

export const chooseExportPath = () => {
  if (hasMediaRecorder()) return 'mediarecorder';
  return null;
};

// ---------------------------------------------------------------------------
// Main entry point
// ---------------------------------------------------------------------------

/**
 * Export the intro as a video file using the best available browser path.
 * Returns a Promise<Blob>.
 *
 * @param {Object} opening - Opening data (logo, credits0..13)
 * @param {number} durationMs - Export duration in ms
 * @param {Function} onProgress - Callback(percent: number) called during export
 * @returns {Promise<Blob>}
 */
export const exportVideo = (opening, durationMs = DEFAULT_DURATION_MS, onProgress) => {
  return new Promise((resolve, reject) => {
    try {
      // ------------------------------------------------------------------
      // 1. Set up canvas for rendering frames
      // ------------------------------------------------------------------
      const canvas = document.createElement('canvas');
      canvas.width = CANVAS_WIDTH;
      canvas.height = CANVAS_HEIGHT;
      const ctx = canvas.getContext('2d');

      ctx.fillStyle = COLOR_BG;
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

      // ------------------------------------------------------------------
      // 2. Capture video stream from canvas
      // ------------------------------------------------------------------
      const stream = canvas.captureStream(TARGET_FPS);

      // ------------------------------------------------------------------
      // 3. Set up background music audio stream
      // ------------------------------------------------------------------
      let audioTrack = null;
      let audioCtx = null;
      let audioElement = null;

      try {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        audioElement = document.createElement('audio');
        audioElement.src = musicPath;
        audioElement.crossOrigin = 'anonymous';
        audioElement.preload = 'auto';

        // Resume AudioContext (required by browser autoplay policy)
        const resumeAudio = () => {
          if (audioCtx && audioCtx.state === 'suspended') {
            audioCtx.resume();
          }
        };
        resumeAudio();

        const audioSource = audioCtx.createMediaElementSource(audioElement);
        const audioDest = audioCtx.createMediaStreamDestination();
        audioSource.connect(audioDest);

        audioElement.play().catch(() => {
          // Autoplay may be blocked; continue without audio
        });

        const tracks = audioDest.stream.getAudioTracks();
        if (tracks.length > 0) {
          audioTrack = tracks[0];
        }
      } catch (e) {
        // Audio is optional — continue without it
        console.warn('Audio setup failed:', e);
      }

      // ------------------------------------------------------------------
      // 4. Combine video + audio tracks into one MediaStream
      // ------------------------------------------------------------------
      const videoTrack = stream.getVideoTracks()[0];
      const combinedTracks = [videoTrack];
      if (audioTrack) combinedTracks.push(audioTrack);
      const combinedStream = new MediaStream(combinedTracks);

      // ------------------------------------------------------------------
      // 5. MediaRecorder
      // ------------------------------------------------------------------
      const mimeType = 'video/webm; codecs=vp9';
      const recorder = MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(mimeType)
        ? new MediaRecorder(combinedStream, { mimeType })
        : new MediaRecorder(combinedStream);
      const chunks = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };

      recorder.onstop = () => {
        // Restore visibility if we un-hid it
        if (introEl && wasHidden) {
          introEl.classList.add('hide');
        }
        // Clean up audio
        if (audioElement) {
          audioElement.pause();
          audioElement.src = '';
        }
        if (audioCtx && audioCtx.state !== 'closed') {
          audioCtx.close();
        }

        const blob = new Blob(chunks, { type: 'video/webm' });
        resolve(blob);
      };

      recorder.onerror = () => {
        if (audioElement) audioElement.pause();
        if (audioCtx && audioCtx.state !== 'closed') audioCtx.close();
        reject(new Error('MediaRecorder failed'));
      };

      // ------------------------------------------------------------------
      // 6. Frame capture loop via html2canvas DOM snapshots
      // ------------------------------------------------------------------
      // Ensure the intro element is visible for html2canvas capture
      const introEl = document.querySelector('#StrangerIntro');
      const wasHidden = introEl && introEl.classList.contains('hide');
      if (introEl && wasHidden) {
        introEl.classList.remove('hide');
      }

      let startTime = null;
      let stopped = false;

      const captureFrame = () => {
        if (stopped) return;

        if (!startTime) startTime = Date.now();
        const t = Date.now() - startTime;

        // Report progress
        if (onProgress) {
          onProgress(Math.min(100, (t / durationMs) * 100));
        }

        if (t >= durationMs) {
          recorder.stop();
          stopped = true;
          return;
        }

        // Capture the actual rendered intro DOM to canvas
        const currentIntro = document.querySelector('#StrangerIntro');
        if (currentIntro) {
          html2canvas(currentIntro, {
            width: CANVAS_WIDTH,
            height: CANVAS_HEIGHT,
            useCORS: true,
            logging: false,
            backgroundColor: COLOR_BG,
          }).then((captured) => {
            ctx.drawImage(captured, 0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
            requestAnimationFrame(captureFrame);
          }).catch(() => {
            // Continue with previous frame on canvas
            requestAnimationFrame(captureFrame);
          });
        } else {
          requestAnimationFrame(captureFrame);
        }
      };

      recorder.start();
      captureFrame();

      // Safety timeout
      setTimeout(() => {
        stopped = true;
        if (recorder.state !== 'inactive') recorder.stop();
      }, durationMs + 10000);

    } catch (err) {
      Sentry.captureException(err, { tags: { component: 'exportVideo' } });
      reject(err);
    }
  });
};

/**
 * Trigger a browser download of a Blob.
 */
export const downloadBlob = (blob, filename = 'stranger-things-intro.webm') => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};
