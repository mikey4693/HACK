/**
 * Safe CSV (RFC 4180 + spreadsheet formula-injection neutralization)
 * and GeoJSON (RFC 7946 FeatureCollection) exporters.
 */
(function (global) {
  'use strict';

  /**
   * Neutralizes spreadsheet formula injection (=, +, -, @, tab, CR) and quotes CSV cells safely.
   * @param {unknown} value
   * @returns {string}
   */
  function escapeCsvCell(value) {
    let str = value === null || value === undefined ? '' : String(value);
    if (/^[=+\-@\t\r]/.test(str)) {
      str = "'" + str;
    }
    if (/[",\r\n]/.test(str)) {
      return '"' + str.replace(/"/g, '""') + '"';
    }
    return str;
  }

  /**
   * Converts georeferenced detections into a safe CSV string.
   * @param {Array} detections
   * @param {object} [meta]
   * @returns {string}
   */
  function detectionsToCsv(detections, meta = {}) {
    const headers = [
      'id',
      'object_class',
      'severity',
      'confidence',
      'bbox_x',
      'bbox_y',
      'bbox_w',
      'bbox_h',
      'latitude',
      'longitude',
      'timestamp',
      'zone_id',
      'data_mode',
      'scenario'
    ];

    const rows = [headers.join(',')];
    const scenarioName = meta.scenarioName || 'Disaster Assessment Demo';

    for (const det of detections || []) {
      const bbox = det.bbox || { x: 0, y: 0, w: 0, h: 0 };
      const row = [
        det.id,
        det.objectClass,
        det.severity,
        typeof det.confidence === 'number' ? det.confidence.toFixed(2) : '',
        bbox.x,
        bbox.y,
        bbox.w,
        bbox.h,
        det.lat,
        det.lon,
        det.timestamp,
        det.zoneId || '',
        det.georefMode || 'Simulated Demo',
        scenarioName
      ].map(escapeCsvCell);
      rows.push(row.join(','));
    }

    return rows.join('\r\n');
  }

  /**
   * Converts georeferenced detections and optional recommendations into an RFC 7946 GeoJSON FeatureCollection.
   * Note: GeoJSON coordinates are always [longitude, latitude].
   * @param {Array} detections
   * @param {Array} [recommendations]
   * @param {object} [meta]
   * @returns {object}
   */
  function detectionsToGeoJson(detections, recommendations = [], meta = {}) {
    const detectionFeatures = (detections || []).map((det) => ({
      type: 'Feature',
      geometry: {
        type: 'Point',
        coordinates: [Number(det.lon), Number(det.lat)]
      },
      properties: {
        featureType: 'detection',
        id: det.id,
        objectClass: det.objectClass,
        severity: det.severity,
        confidence: det.confidence,
        bbox: det.bbox,
        timestamp: det.timestamp,
        zoneId: det.zoneId || null,
        simulated: true,
        georefMode: det.georefMode || 'Simulated Demo'
      }
    }));

    const routeFeatures = (recommendations || [])
      .filter((r) => r.routeInfo && r.routeInfo.reachable && r.routeInfo.route)
      .map((r) => ({
        type: 'Feature',
        geometry: {
          type: 'LineString',
          coordinates: r.routeInfo.route.coordinates.map((c) => [Number(c.lon), Number(c.lat)])
        },
        properties: {
          featureType: 'recommended_route',
          zoneId: r.id,
          zoneName: r.name,
          priorityRank: r.rank,
          urgencyScore: r.urgency.score,
          facility: r.routeInfo.facility ? r.routeInfo.facility.name : null,
          distanceMetres: r.routeInfo.totalDistanceM,
          etaMinutes: r.routeInfo.etaMinutes,
          simulated: true
        }
      }));

    return {
      type: 'FeatureCollection',
      metadata: {
        system: 'AEGIS-AI Disaster Assessment Prototype',
        generatedAt: meta.generatedAt || new Date().toISOString(),
        scenario: meta.scenarioName || 'Simulated Demo',
        disclaimer: 'Prototype demo output. Simulated/estimated coordinates unless telemetry is externally verified.'
      },
      features: [...detectionFeatures, ...routeFeatures]
    };
  }

  const api = {
    escapeCsvCell,
    detectionsToCsv,
    detectionsToGeoJson
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  global.DisasterApp = global.DisasterApp || {};
  global.DisasterApp.Exporters = api;
})(typeof window !== 'undefined' ? window : globalThis);
