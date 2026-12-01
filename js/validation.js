/**
 * Upload, metadata, and input validation utilities.
 * Keeps all validation deterministic, strict, and free of external dependencies.
 */
(function (global) {
  'use strict';

  const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB safety cap

  const ALLOWED_IMAGE_TYPES = {
    'image/png': ['.png'],
    'image/jpeg': ['.jpg', '.jpeg'],
    'image/webp': ['.webp']
  };

  const ALLOWED_VIDEO_TYPES = {
    'video/mp4': ['.mp4'],
    'video/webm': ['.webm'],
    'video/quicktime': ['.mov']
  };

  /**
   * Sanitizes a user-provided filename to safe printable characters only.
   * @param {string} name
   * @returns {string}
   */
  function sanitizeFilename(name) {
    if (typeof name !== 'string') return 'unnamed_file';
    const base = name.split(/[/\\]/).pop() || 'unnamed_file';
    const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/^\.+/, '');
    return cleaned.slice(0, 120) || 'unnamed_file';
  }

  /**
   * Extracts lowercase file extension including leading dot.
   * @param {string} name
   * @returns {string}
   */
  function getExtension(name) {
    if (typeof name !== 'string') return '';
    const idx = name.lastIndexOf('.');
    return idx >= 0 ? name.slice(idx).toLowerCase() : '';
  }

  /**
   * Inspects file magic bytes to verify actual binary signature matches image/video format.
   * @param {Uint8Array} bytes
   * @returns {'png'|'jpeg'|'webp'|'mp4'|'webm'|'mov'|'unknown'}
   */
  function detectMagicSignature(bytes) {
    if (!(bytes instanceof Uint8Array) || bytes.length < 12) {
      return 'unknown';
    }
    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    ) {
      return 'png';
    }
    // JPEG: FF D8 FF
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
      return 'jpeg';
    }
    // WebP: RIFF....WEBP
    if (
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    ) {
      return 'webp';
    }
    // WebM / Matroska: 1A 45 DF A3
    if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) {
      return 'webm';
    }
    // ISO Base Media (MP4 / MOV): ....ftyp
    if (bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) {
      const brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
      if (brand === 'qt  ') return 'mov';
      return 'mp4';
    }
    return 'unknown';
  }

  /**
   * Validates metadata + optional magic-byte header for an uploaded media file.
   * @param {{name: string, size: number, type: string}} fileMeta
   * @param {Uint8Array|null} [headerBytes]
   * @returns {{valid: boolean, kind: 'image'|'video'|null, sanitizedName: string, errors: string[]}}
   */
  function validateMediaFile(fileMeta, headerBytes) {
    const errors = [];
    if (!fileMeta || typeof fileMeta !== 'object') {
      return { valid: false, kind: null, sanitizedName: 'unnamed_file', errors: ['No file provided.'] };
    }

    const sanitizedName = sanitizeFilename(fileMeta.name);
    const ext = getExtension(fileMeta.name);
    const mime = (fileMeta.type || '').toLowerCase();

    if (typeof fileMeta.size !== 'number' || fileMeta.size <= 0) {
      errors.push('File appears to be empty (0 bytes).');
    } else if (fileMeta.size > MAX_FILE_SIZE_BYTES) {
      errors.push('File exceeds the 50 MB prototype upload limit.');
    }

    let kind = null;
    if (ALLOWED_IMAGE_TYPES[mime] && ALLOWED_IMAGE_TYPES[mime].includes(ext)) {
      kind = 'image';
    } else if (ALLOWED_VIDEO_TYPES[mime] && ALLOWED_VIDEO_TYPES[mime].includes(ext)) {
      kind = 'video';
    } else if (!mime && ['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) {
      kind = 'image';
    } else if (!mime && ['.mp4', '.webm', '.mov'].includes(ext)) {
      kind = 'video';
    } else {
      errors.push('Unsupported file type. Allowed formats: PNG, JPG, WebP, MP4, WebM, MOV.');
    }

    if (headerBytes instanceof Uint8Array && headerBytes.length >= 12) {
      const sig = detectMagicSignature(headerBytes);
      if (sig === 'unknown') {
        errors.push('File signature check failed: file header does not match a valid image or video.');
      } else if (kind === 'image' && !['png', 'jpeg', 'webp'].includes(sig)) {
        errors.push('File extension/MIME claims image, but binary header is not a supported image.');
      } else if (kind === 'video' && !['mp4', 'webm', 'mov'].includes(sig)) {
        errors.push('File extension/MIME claims video, but binary header is not a supported video.');
      }
    }

    return {
      valid: errors.length === 0,
      kind: errors.length === 0 ? kind : null,
      sanitizedName,
      errors
    };
  }

  /**
   * Validates UAV GNSS, orientation, and camera intrinsic parameters.
   * @param {object} params
   * @returns {{valid: boolean, errors: string[], sanitized: object}}
   */
  function validateCameraTelemetry(params) {
    const errors = [];
    const num = (v, fallback) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);

    const lat = num(Number(params && params.lat), NaN);
    const lon = num(Number(params && params.lon), NaN);
    const altMeters = num(Number(params && params.altMeters), NaN);
    const pitchDeg = num(Number(params && params.pitchDeg), NaN);
    const yawDeg = num(Number(params && params.yawDeg), NaN);
    const rollDeg = num(Number(params && params.rollDeg), 0);
    const focalLengthMm = num(Number(params && params.focalLengthMm), NaN);
    const sensorWidthMm = num(Number(params && params.sensorWidthMm), 13.2);
    const sensorHeightMm = num(Number(params && params.sensorHeightMm), 8.8);
    const imageWidthPx = num(Number(params && params.imageWidthPx), 1280);
    const imageHeightPx = num(Number(params && params.imageHeightPx), 720);

    if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
      errors.push('UAV latitude must be between -90 and 90 degrees.');
    }
    if (!Number.isFinite(lon) || lon < -180 || lon > 180) {
      errors.push('UAV longitude must be between -180 and 180 degrees.');
    }
    if (!Number.isFinite(altMeters) || altMeters < 5 || altMeters > 5000) {
      errors.push('UAV altitude AGL must be between 5 and 5000 metres.');
    }
    if (!Number.isFinite(pitchDeg) || pitchDeg < -90 || pitchDeg > -10) {
      errors.push('Camera pitch must be between -90 (nadir straight down) and -10 degrees.');
    }
    if (!Number.isFinite(yawDeg) || yawDeg < -360 || yawDeg > 360) {
      errors.push('Camera yaw/heading must be between -360 and 360 degrees.');
    }
    if (!Number.isFinite(rollDeg) || rollDeg < -45 || rollDeg > 45) {
      errors.push('Camera roll must be between -45 and 45 degrees.');
    }
    if (!Number.isFinite(focalLengthMm) || focalLengthMm < 2 || focalLengthMm > 300) {
      errors.push('Focal length must be between 2 and 300 mm.');
    }

    return {
      valid: errors.length === 0,
      errors,
      sanitized: {
        lat,
        lon,
        altMeters,
        pitchDeg,
        yawDeg,
        rollDeg,
        focalLengthMm,
        sensorWidthMm,
        sensorHeightMm,
        imageWidthPx,
        imageHeightPx
      }
    };
  }

  const api = {
    MAX_FILE_SIZE_BYTES,
    sanitizeFilename,
    getExtension,
    detectMagicSignature,
    validateMediaFile,
    validateCameraTelemetry
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  global.DisasterApp = global.DisasterApp || {};
  global.DisasterApp.Validation = api;
})(typeof window !== 'undefined' ? window : globalThis);
