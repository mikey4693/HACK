/**
 * Annotated Image & Video Canvas Viewer.
 * Draws uploaded image/video frames OR synthetic UAV scenes, overlaid with
 * bounding boxes, class/severity tags, telemetry HUD, and click selection.
 */
(function (global) {
  'use strict';

  const CLASS_COLORS = {
    Person: '#facc15',
    Vehicle: '#38bdf8',
    Building: '#fb7185',
    'Flooded Area': '#22d3ee',
    'Road Blockage': '#f97316'
  };

  class MediaViewer {
    constructor(canvas, options = {}) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.onSelectDetection = options.onSelectDetection || (() => {});
      this.onProgress = options.onProgress || (() => {});
      this.scenario = null;
      this.detections = [];
      this.selectedDetectionId = null;
      this.layerMode = 'post'; // 'post' | 'pre' | 'sar'
      this.showBoxes = true;
      this.mediaKind = 'synthetic'; // 'synthetic' | 'image' | 'video'
      this.imageEl = null;
      this.videoEl = null;
      this.isPlaying = false;
      this.progress = 0; // 0..1 for synthetic video
      this.rafId = null;
      this.lastTick = 0;

      this.canvas.addEventListener('click', (e) => this._handleClick(e));
    }

    setScenario(scenario, detections) {
      this.scenario = scenario;
      this.detections = detections || [];
      if (this.mediaKind === 'synthetic') {
        this.render();
      } else {
        this.render();
      }
    }

    setDetections(detections) {
      this.detections = detections || [];
      this.render();
    }

    setSelectedDetection(id) {
      this.selectedDetectionId = id;
      this.render();
    }

    setLayerMode(mode) {
      this.layerMode = mode;
      this.render();
    }

    setShowBoxes(show) {
      this.showBoxes = Boolean(show);
      this.render();
    }

    useSyntheticMode() {
      this.stopPlayback();
      this.mediaKind = 'synthetic';
      this.imageEl = null;
      this.videoEl = null;
      this.progress = 0;
      this.render();
    }

    useUploadedImage(imgElement) {
      this.stopPlayback();
      this.mediaKind = 'image';
      this.imageEl = imgElement;
      this.videoEl = null;
      this.render();
    }

    useUploadedVideo(videoElement) {
      this.stopPlayback();
      this.mediaKind = 'video';
      this.videoEl = videoElement;
      this.imageEl = null;
      this.render();
    }

    togglePlayback() {
      if (this.isPlaying) {
        this.stopPlayback();
        return false;
      }
      this.isPlaying = true;
      if (this.mediaKind === 'video' && this.videoEl) {
        this.videoEl.play().catch(() => {});
      }
      this.lastTick = performance.now();
      const step = (now) => {
        if (!this.isPlaying) return;
        const dt = (now - this.lastTick) / 1000;
        this.lastTick = now;
        if (this.mediaKind === 'synthetic') {
          this.progress = (this.progress + dt * 0.14) % 1;
          this.onProgress(this.progress);
        } else if (this.mediaKind === 'video' && this.videoEl && Number.isFinite(this.videoEl.duration) && this.videoEl.duration > 0) {
          this.progress = this.videoEl.currentTime / this.videoEl.duration;
          this.onProgress(this.progress);
        }
        this.render();
        this.rafId = requestAnimationFrame(step);
      };
      this.rafId = requestAnimationFrame(step);
      return true;
    }

    stopPlayback() {
      this.isPlaying = false;
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      if (this.mediaKind === 'video' && this.videoEl && !this.videoEl.paused) {
        this.videoEl.pause();
      }
      this.render();
    }

    setProgress(p) {
      this.progress = Math.max(0, Math.min(1, p));
      if (this.mediaKind === 'video' && this.videoEl && Number.isFinite(this.videoEl.duration)) {
        this.videoEl.currentTime = this.progress * this.videoEl.duration;
      }
      this.render();
    }

    render() {
      const { canvas, ctx } = this;
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      if (this.mediaKind === 'image' && this.imageEl) {
        this._drawAspectMedia(this.imageEl, this.imageEl.naturalWidth || w, this.imageEl.naturalHeight || h);
      } else if (this.mediaKind === 'video' && this.videoEl) {
        this._drawAspectMedia(this.videoEl, this.videoEl.videoWidth || w, this.videoEl.videoHeight || h);
      } else if (this.scenario && global.DisasterApp.Samples) {
        global.DisasterApp.Samples.drawSyntheticAerialScene(ctx, w, h, this.scenario, {
          layerMode: this.layerMode,
          progress: this.progress,
          isPlaying: this.isPlaying
        });
      }

      // Apply visual tint when user switches to SAR view on uploaded media
      if (this.mediaKind !== 'synthetic' && this.layerMode === 'sar') {
        ctx.fillStyle = 'rgba(8, 47, 73, 0.45)';
        ctx.fillRect(0, 0, w, h);
      }

      if (this.showBoxes && (this.mediaKind !== 'synthetic' || this.layerMode !== 'pre')) {
        this._drawDetections();
      }
      this._drawHudBanner();
    }

    _drawAspectMedia(el, srcW, srcH) {
      const { canvas, ctx } = this;
      ctx.fillStyle = '#090d16';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const scale = Math.min(canvas.width / srcW, canvas.height / srcH);
      const dw = srcW * scale;
      const dh = srcH * scale;
      const dx = (canvas.width - dw) / 2;
      const dy = (canvas.height - dh) / 2;
      ctx.drawImage(el, dx, dy, dw, dh);
    }

    _drawDetections() {
      const { ctx } = this;
      const shift = this.mediaKind === 'synthetic' ? Math.sin(this.progress * Math.PI * 2) : 0;

      for (const det of this.detections) {
        const color = CLASS_COLORS[det.objectClass] || '#38bdf8';
        const isSelected = det.id === this.selectedDetectionId;
        const x = det.bbox.x + (det.drift ? det.drift.dx * shift : 0);
        const y = det.bbox.y + (det.drift ? det.drift.dy * shift : 0);
        const w = det.bbox.w;
        const h = det.bbox.h;

        ctx.save();
        ctx.strokeStyle = isSelected ? '#ffffff' : color;
        ctx.lineWidth = isSelected ? 3.5 : 2.2;
        ctx.strokeRect(x, y, w, h);

        if (isSelected) {
          ctx.strokeStyle = color;
          ctx.lineWidth = 2;
          ctx.strokeRect(x - 3, y - 3, w + 6, h + 6);
        }

        const label = `${det.objectClass} (${Math.round((det.confidence || 0.8) * 100)}%) [${det.severity.toUpperCase()}]`;
        ctx.font = '600 12px system-ui, -apple-system, sans-serif';
        const textW = ctx.measureText(label).width;
        const tagY = y > 22 ? y - 20 : y + 2;

        ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
        ctx.fillRect(x, tagY, textW + 10, 18);
        ctx.fillStyle = color;
        ctx.fillText(label, x + 5, tagY + 13);
        ctx.restore();
      }
    }

    _drawHudBanner() {
      const { canvas, ctx } = this;
      ctx.save();
      const isUpload = this.mediaKind !== 'synthetic';
      const bannerText = isUpload
        ? `UPLOADED ${this.mediaKind.toUpperCase()} PREVIEW | LIVE DETECTION NOT IMPLEMENTED`
        : this.layerMode === 'sar'
          ? 'MODE: SIMULATED SAR | LAYER: SYNTHETIC'
          : this.layerMode === 'pre'
            ? 'MODE: PRE-EVENT BASELINE (NO HAZARD BOXES) | SYNTHETIC'
            : 'MODE: SIMULATED DEMO DETECTIONS | LAYER: SYNTHETIC';

      ctx.font = '700 11px system-ui, -apple-system, sans-serif';
      const textW = ctx.measureText(bannerText).width;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
      ctx.fillRect(10, 10, textW + 18, 26);
      ctx.fillStyle = isUpload ? '#7dd3fc' : '#fde047';
      ctx.fillText(bannerText, 19, 27);

      if (isUpload && this.detections.length === 0) {
        const msg = 'Live AI object detection is not implemented in this browser prototype.';
        ctx.font = '600 11px system-ui, -apple-system, sans-serif';
        const mw = ctx.measureText(msg).width;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
        ctx.fillRect(10, 42, mw + 18, 24);
        ctx.fillStyle = '#e2e8f0';
        ctx.fillText(msg, 19, 58);
      }

      if (this.scenario && this.scenario.telemetry) {
        const t = this.scenario.telemetry;
        const hud = `GNSS ${t.lat.toFixed(4)}, ${t.lon.toFixed(4)} | ALT ${t.altMeters}m | PITCH ${t.pitchDeg}°`;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
        ctx.fillRect(10, canvas.height - 32, 345, 22);
        ctx.fillStyle = '#e2e8f0';
        ctx.font = '600 11px monospace';
        ctx.fillText(hud, 18, canvas.height - 17);
      }
      ctx.restore();
    }

    _handleClick(event) {
      const rect = this.canvas.getBoundingClientRect();
      const scaleX = this.canvas.width / rect.width;
      const scaleY = this.canvas.height / rect.height;
      const clickX = (event.clientX - rect.left) * scaleX;
      const clickY = (event.clientY - rect.top) * scaleY;
      const shift = this.mediaKind === 'synthetic' ? Math.sin(this.progress * Math.PI * 2) : 0;

      for (const det of this.detections) {
        const x = det.bbox.x + (det.drift ? det.drift.dx * shift : 0);
        const y = det.bbox.y + (det.drift ? det.drift.dy * shift : 0);
        if (clickX >= x && clickX <= x + det.bbox.w && clickY >= y && clickY <= y + det.bbox.h) {
          this.selectedDetectionId = det.id;
          this.render();
          this.onSelectDetection(det);
          return;
        }
      }
    }

    exportSnapshotDataUrl() {
      this.render();
      return this.canvas.toDataURL('image/png');
    }
  }

  global.DisasterApp = global.DisasterApp || {};
  global.DisasterApp.MediaViewer = MediaViewer;
})(typeof window !== 'undefined' ? window : globalThis);
