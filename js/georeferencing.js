/**
 * Planar UAV Georeferencing & Positional Error Evaluation.
 * Projects image pixel coordinates onto flat ground plane using:
 * - UAV GNSS (lat, lon, altitude AGL)
 * - Camera orientation (yaw/heading clockwise from North, pitch from horizontal, roll)
 * - Camera intrinsic parameters (focal length, sensor width/height, image dimensions)
 */
(function (global) {
  'use strict';

  const EARTH_RADIUS_M = 6371000;
  const DEG_TO_RAD = Math.PI / 180;
  const RAD_TO_DEG = 180 / Math.PI;
  const TARGET_MPE_METRES = 10;

  /**
   * Computes great-circle Haversine distance in metres between two WGS84 points.
   * @param {number} lat1
   * @param {number} lon1
   * @param {number} lat2
   * @param {number} lon2
   * @returns {number}
   */
  function haversineDistanceMetres(lat1, lon1, lat2, lon2) {
    const dLat = (lat2 - lat1) * DEG_TO_RAD;
    const dLon = (lon2 - lon1) * DEG_TO_RAD;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * DEG_TO_RAD) *
        Math.cos(lat2 * DEG_TO_RAD) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return EARTH_RADIUS_M * c;
  }

  /**
   * Projects a pixel coordinate (px, py) to world (lat, lon) on a flat ground plane at z = 0.
   * Coordinate convention:
   * - pitchDeg: -90 = straight down (nadir), -45 = tilted 45 deg forward below horizon
   * - yawDeg: 0 = camera facing North, 90 = East, 180 = South, 270 = West
   * - rollDeg: rotation around camera forward optical axis
   * @param {number} px
   * @param {number} py
   * @param {object} telemetry
   * @returns {{lat: number, lon: number, eastOffsetM: number, northOffsetM: number, groundRangeM: number}}
   */
  function projectPixelToGround(px, py, telemetry) {
    const {
      lat,
      lon,
      altMeters,
      pitchDeg,
      yawDeg,
      rollDeg = 0,
      focalLengthMm,
      sensorWidthMm,
      sensorHeightMm,
      imageWidthPx,
      imageHeightPx
    } = telemetry;

    // Principal point assumed at image center (cx, cy)
    const fx = (focalLengthMm / sensorWidthMm) * imageWidthPx;
    const fy = (focalLengthMm / sensorHeightMm) * imageHeightPx;
    const cx = imageWidthPx / 2;
    const cy = imageHeightPx / 2;

    // Normalized camera ray in camera frame:
    // +x right, +y down in image (so -y is up in camera), +z forward along optical axis
    const xCam = (px - cx) / fx;
    const yCam = -(py - cy) / fy;
    const zCam = 1;

    // Apply roll around optical z axis
    const roll = rollDeg * DEG_TO_RAD;
    const xr = xCam * Math.cos(roll) - yCam * Math.sin(roll);
    const yr = xCam * Math.sin(roll) + yCam * Math.cos(roll);
    const zr = zCam;

    // Apply pitch around camera right axis.
    // At pitch = -90 deg (nadir): optical axis (0,0,1) points straight down (0,0,-1) in ENU,
    // and image top (+yr) points forward (North when yaw=0).
    const pitch = pitchDeg * DEG_TO_RAD;
    const forwardHoriz = zr * Math.cos(pitch) - yr * Math.sin(pitch);
    const up = zr * Math.sin(pitch) + yr * Math.cos(pitch);
    const right = xr;

    // Guard against rays pointing at or above the horizon
    const safeUp = up >= -0.05 ? -0.05 : up;
    const t = -altMeters / safeUp;

    const localForwardM = forwardHoriz * t;
    const localRightM = right * t;

    // Rotate horizontal local (right, forward) by yaw clockwise from North
    const yaw = yawDeg * DEG_TO_RAD;
    const eastOffsetM = localForwardM * Math.sin(yaw) + localRightM * Math.cos(yaw);
    const northOffsetM = localForwardM * Math.cos(yaw) - localRightM * Math.sin(yaw);

    const estLat = lat + (northOffsetM / EARTH_RADIUS_M) * RAD_TO_DEG;
    const estLon =
      lon + (eastOffsetM / (EARTH_RADIUS_M * Math.cos(lat * DEG_TO_RAD))) * RAD_TO_DEG;

    return {
      lat: Number(estLat.toFixed(6)),
      lon: Number(estLon.toFixed(6)),
      eastOffsetM: Number(eastOffsetM.toFixed(2)),
      northOffsetM: Number(northOffsetM.toFixed(2)),
      groundRangeM: Number(Math.hypot(eastOffsetM, northOffsetM).toFixed(2))
    };
  }

  /**
   * Computes ground footprint corners of the image for map visualization.
   * @param {object} telemetry
   * @returns {Array<{lat: number, lon: number}>}
   */
  function computeImageFootprint(telemetry) {
    const w = telemetry.imageWidthPx;
    const h = telemetry.imageHeightPx;
    return [
      projectPixelToGround(0, 0, telemetry),
      projectPixelToGround(w, 0, telemetry),
      projectPixelToGround(w, h, telemetry),
      projectPixelToGround(0, h, telemetry)
    ];
  }

  /**
   * Evaluates georeferencing accuracy against ground-truth reference points
   * and compares Mean Positional Error (MPE) against the 10-metre competition target.
   * @param {Array<{id: string, label?: string, estimatedLat: number, estimatedLon: number, actualLat: number, actualLon: number}>} pairs
   * @param {number} [targetMetres=10]
   * @returns {{count: number, meanErrorM: number, maxErrorM: number, minErrorM: number, withinTarget: boolean, targetMetres: number, perPoint: Array}}
   */
  function evaluateGeoreferencingAccuracy(pairs, targetMetres = TARGET_MPE_METRES) {
    if (!Array.isArray(pairs) || pairs.length === 0) {
      return {
        count: 0,
        meanErrorM: 0,
        maxErrorM: 0,
        minErrorM: 0,
        withinTarget: false,
        targetMetres,
        perPoint: []
      };
    }

    const perPoint = pairs.map((p) => {
      const errorM = haversineDistanceMetres(
        p.estimatedLat,
        p.estimatedLon,
        p.actualLat,
        p.actualLon
      );
      return {
        id: p.id,
        label: p.label || p.id,
        errorM: Number(errorM.toFixed(2))
      };
    });

    const sum = perPoint.reduce((acc, item) => acc + item.errorM, 0);
    const meanErrorM = Number((sum / perPoint.length).toFixed(2));
    const maxErrorM = Number(Math.max(...perPoint.map((p) => p.errorM)).toFixed(2));
    const minErrorM = Number(Math.min(...perPoint.map((p) => p.errorM)).toFixed(2));

    return {
      count: perPoint.length,
      meanErrorM,
      maxErrorM,
      minErrorM,
      withinTarget: meanErrorM <= targetMetres,
      targetMetres,
      perPoint
    };
  }

  const api = {
    EARTH_RADIUS_M,
    TARGET_MPE_METRES,
    haversineDistanceMetres,
    projectPixelToGround,
    computeImageFootprint,
    evaluateGeoreferencingAccuracy
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  global.DisasterApp = global.DisasterApp || {};
  global.DisasterApp.Georeferencing = api;
})(typeof window !== 'undefined' ? window : globalThis);
