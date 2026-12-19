/**
 * exportVideo.js
 *
 * In-browser video export for the Stranger Things Intro Creator.
 * Replaces the old paid remote render API (upsidedown.kassellabs.io + Stripe).
 *
 * Strategy — feature detection, never user-agent sniffing:
 *
 * 1. MediaRecorder + canvas captureStream (Chrome, Firefox, Edge, Safari 14+) → WebM
 * 2. If MediaRecorder is unavailable → error with suggestion to use a modern browser
 *
 * The intro is rendered to a canvas using Canvas 2D, driven by the same opening
 * data (logo + credits) as the DOM preview. No server, no queue, no payment —
 * the video is encoded entirely in the browser.
 */

import * as Sentry from '@sentry/browser';

const CANVAS_WIDTH = 1920;
const CANVAS_HEIGHT = 1080;
const FPS = 60;

// Full Stranger Things intro sequence ≈ 2 min 30 s
const DEFAULT_DURATION_MS = 150000;

const COLOR_TITLE = '#C11B1F';
const COLOR_CREDITS = '#A8A6A7';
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
// Canvas-based intro renderer (mirrors the DOM preview timing)
// ---------------------------------------------------------------------------

/**
 * Draw one frame of the intro to a CanvasRenderingContext2D.
 * `t` = elapsed ms since intro start. `opening` = logo + credits data.
 */
export const drawIntroFrame = (ctx, t, opening) => {
  const w = CANVAS_WIDTH;
  const h = CANVAS_HEIGHT;

  // Background
  ctx.fillStyle = COLOR_BG;
  ctx.fillRect(0, 0, w, h);

  const logo = (opening && opening.logo) || 'STRANGER\nTHINGS';
  const brk = logo.indexOf('\n');
  const word1 = brk === -1 ? logo : logo.substring(0, brk).toUpperCase();
  const word2 = brk === -1 ? '' : logo.substring(brk + 1).toUpperCase();

  // --- Timing (mirrors strangerScript.js startAnimation) ---
  const creditsMs = 3000;
  const scenesMs = [creditsMs, creditsMs * 2, creditsMs, creditsMs, creditsMs, creditsMs, creditsMs * 2, 19500];

  let offset = 0;
  let sceneIdx = -1;
  for (let i = 0; i < scenesMs.length; i++) {
    if (t >= offset && t < offset + scenesMs[i]) {
      sceneIdx = i;
      break;
    }
    offset += scenesMs[i];
  }

  // --- Scene letters (A N R S G I A T H N G) ---
  const sceneLetters = ['A', 'N', 'R', 'S', 'G', 'I', 'A', 'T', 'H', 'N', 'G'];
  if (sceneIdx >= 0 && sceneIdx < sceneLetters.length) {
    const sceneProgress = (t - offset) / scenesMs[sceneIdx];
    const alpha = Math.min(1, sceneProgress * 3);
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.font = 'bold 240px ITC-Avant-Garde-Gothic, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = `rgba(255, 255, 255, ${alpha * 0.85})`;
    ctx.strokeStyle = COLOR_TITLE;
    ctx.lineWidth = 6;
    ctx.strokeText(sceneLetters[sceneIdx], 0, 0);
    ctx.fillText(sceneLetters[sceneIdx], 0, 0);
    ctx.restore();
  }

  // --- Full title (STRANGER THINGS) ---
  const titleStart = scenesMs.reduce((a, b) => a + b, 0);
  if (t >= titleStart) {
    const titleProgress = Math.min(1, (t - titleStart) / 3000);
    const ty = h / 2 - 100 - (1 - titleProgress) * 200;
    ctx.save();
    ctx.translate(w / 2, ty);
    ctx.font = 'bold 120px BenguiatITCW01-BoldCn, ITC-Avant-Garde-Gothic, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = COLOR_TITLE;
    ctx.lineWidth = 8;
    ctx.strokeText(word1, 0, -40);
    ctx.fillStyle = COLOR_TITLE;
    ctx.fillText(word1, 0, -40);
    ctx.strokeText(word2, 0, 40);
    ctx.fillText(word2, 0, 40);
    ctx.restore();
  }

  // --- Scrolling credits ---
  const credits = [
    opening && opening.credits0 ? opening.credits0 : 'A NETFLIX ORIGINAL SERIES',
    opening && opening.credits1 ? opening.credits1 : 'WINONA RYDER',
    opening && opening.credits2 ? opening.credits2 : 'DAVID HARBOUR',
    opening && opening.credits3 ? opening.credits3 : 'FINN WOLFHARD\nMILLIE BOBBY BROWN',
    opening && opening.credits4 ? opening.credits4 : 'GATEN MATARAZZO\nCALEB McLAUGHLIN',
    opening && opening.credits5 ? opening.credits5 : 'NATALIA DYER\nCHARLIE HEATON',
    opening && opening.credits6 ? opening.credits6 : 'CARA BUONO',
    opening && opening.credits7 ? opening.credits7 : 'And\nMATTHEW MODINE',
    opening && opening.credits8 ? opening.credits8 : 'Co-Executive Producer\nIAIN PATERSON',
    opening && opening.credits9 ? opening.credits9 : 'Executive Producer\nKARL GAJDUSEK',
    opening && opening.credits10 ? opening.credits10 : 'Executive Producers\nCINDY HOLLAND\nBRIAN WRIGHT\nMATT THUNELL',
    opening && opening.credits11 ? opening.credits11 : 'Executive Producers\nSHAWN LEVY\nDAN COHEN',
    opening && opening.credits12 ? opening.credits12 : 'Executive Producers\nTHE DUFFER BROTHERS',
    opening && opening.credits13 ? opening.credits13 : 'Created By\nTHE DUFFER BROTHERS',
  ];

  const creditStart = titleStart + 3000;
  if (t >= creditStart) {
    const creditElapsed = t - creditStart;
    const creditSpeed = 2.2;
    const lineHeight = 90;
    const startY = h + 100;

    ctx.save();
    ctx.translate(w / 2, startY - creditElapsed * creditSpeed);
    ctx.font = 'bold 48px ITC-Avant-Garde-Gothic, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    credits.forEach((credit, i) => {
      const lines = credit.split('\n');
      lines.forEach((line, j) => {
        const y = i * lineHeight + j * 56 - lineHeight / 2;
        const alpha = Math.max(0, Math.min(1, 1 - Math.abs(y) / 400));
        ctx.fillStyle = `rgba(168, 166, 167, ${alpha})`;
        ctx.fillText(line, 0, y);
      });
    });
    ctx.restore();
  }
};

// ---------------------------------------------------------------------------
// Path 1: MediaRecorder → WebM
// ---------------------------------------------------------------------------

export const exportViaMediaRecorder = (opening, durationMs = DEFAULT_DURATION_MS) => {
  return new Promise((resolve, reject) => {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = CANVAS_WIDTH;
      canvas.height = CANVAS_HEIGHT;
      const ctx = canvas.getContext('2d');

      let stream;
      try {
        stream = canvas.captureStream(FPS);
      } catch (e) {
        reject(new Error('Canvas captureStream not supported'));
        return;
      }

      const mimeType = 'video/webm; codecs=vp9';
      const recorder = MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(mimeType)
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      const chunks = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };

      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: 'video/webm' });
        resolve(blob);
      };

      recorder.onerror = () => {
        reject(new Error('MediaRecorder failed'));
      };

      let startTime = null;
      let animId = null;

      const animate = (now) => {
        if (!startTime) startTime = now;
        const t = now - startTime;

        if (t >= durationMs) {
          recorder.stop();
          cancelAnimationFrame(animId);
          return;
        }

        ctx.fillStyle = COLOR_BG;
        ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
        drawIntroFrame(ctx, t, opening);

        animId = requestAnimationFrame(animate);
      };

      recorder.start();
      animId = requestAnimationFrame(animate);

      setTimeout(() => {
        if (recorder.state !== 'inactive') recorder.stop();
        cancelAnimationFrame(animId);
      }, durationMs + 5000);

    } catch (err) {
      reject(err);
    }
  });
};

// ---------------------------------------------------------------------------
// Main entry point
// ---------------------------------------------------------------------------

/**
 * Export the intro as a video file using the best available browser path.
 * Returns a Blob.
 *
 * @param {Object} opening - Opening data (logo, credits0..13)
 * @param {number} durationMs - Export duration in ms
 * @returns {Promise<Blob>}
 */
export const exportVideo = async (opening, durationMs = DEFAULT_DURATION_MS) => {
  const path = chooseExportPath();

  if (!path) {
    throw new Error(
      'MediaRecorder is not supported in this browser. Please use Chrome, Firefox, or Edge to export video.',
    );
  }

  try {
    switch (path) {
      case 'mediarecorder':
        return await exportViaMediaRecorder(opening, durationMs);
      default:
        throw new Error(`Unknown export path: ${path}`);
    }
  } catch (err) {
    Sentry.captureException(err, { tags: { component: 'exportVideo', path } });
    throw err;
  }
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
