/**
 * Automated Unit Tests for AEGIS-AI Core Modules.
 * Runnable directly in any browser via tests.html (and compatible with CommonJS if run in Node).
 */
(function (global) {
  'use strict';

  const { Validation, Georeferencing, Routing, Agents, Exporters, Samples } = global.DisasterApp;

  function assert(condition, message) {
    if (!condition) {
      throw new Error(message || 'Assertion failed');
    }
  }

  function assertClose(actual, expected, tolerance, message) {
    if (Math.abs(actual - expected) > tolerance) {
      throw new Error(`${message}: expected ~${expected} (+/- ${tolerance}), got ${actual}`);
    }
  }

  function runAllTests() {
    const tests = [];
    function test(name, fn) {
      tests.push({ name, fn });
    }

    // --- 1. Validation Tests ---
    test('Validation: accepts valid PNG header and metadata', () => {
      const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 1]);
      const res = Validation.validateMediaFile(
        { name: 'uav_frame.png', size: 102400, type: 'image/png' },
        pngBytes
      );
      assert(res.valid === true, 'Valid PNG should pass');
      assert(res.kind === 'image', 'Kind should be image');
    });

    test('Validation: rejects spoofed PNG with non-image magic bytes', () => {
      const htmlBytes = new Uint8Array([0x3c, 0x73, 0x63, 0x72, 0x69, 0x70, 0x74, 0x3e, 0x00, 0x00, 0x00, 0x00]);
      const res = Validation.validateMediaFile(
        { name: 'fake.png', size: 500, type: 'image/png' },
        htmlBytes
      );
      assert(res.valid === false, 'Spoofed PNG must be rejected');
    });

    test('Validation: rejects files over 50 MB and empty files', () => {
      const huge = Validation.validateMediaFile({
        name: 'big.mp4',
        size: Validation.MAX_FILE_SIZE_BYTES + 1,
        type: 'video/mp4'
      });
      const empty = Validation.validateMediaFile({ name: 'empty.jpg', size: 0, type: 'image/jpeg' });
      assert(huge.valid === false, 'File > 50 MB must be rejected');
      assert(empty.valid === false, '0-byte file must be rejected');
    });

    test('Validation: sanitizes unsafe filenames', () => {
      const clean = Validation.sanitizeFilename('../../<script>alert(1)</script>.jpg');
      assert(!clean.includes('/') && !clean.includes('<') && !clean.includes('>'), 'Unsafe chars must be removed');
    });

    test('Validation: validates camera telemetry bounds', () => {
      const bad = Validation.validateCameraTelemetry({
        lat: 120,
        lon: 80,
        altMeters: 100,
        pitchDeg: -85,
        yawDeg: 0,
        focalLengthMm: 24
      });
      const good = Validation.validateCameraTelemetry({
        lat: 13.01,
        lon: 80.23,
        altMeters: 120,
        pitchDeg: -85,
        yawDeg: 10,
        focalLengthMm: 24
      });
      assert(bad.valid === false, 'Latitude > 90 must fail');
      assert(good.valid === true, 'Valid telemetry must pass');
    });

    // --- 2. Georeferencing Tests ---
    test('Georeferencing: nadir center pixel maps directly to UAV GNSS position', () => {
      const tel = {
        lat: 13.01,
        lon: 80.23,
        altMeters: 120,
        pitchDeg: -90,
        yawDeg: 0,
        rollDeg: 0,
        focalLengthMm: 24,
        sensorWidthMm: 13.2,
        sensorHeightMm: 8.8,
        imageWidthPx: 960,
        imageHeightPx: 540
      };
      const proj = Georeferencing.projectPixelToGround(480, 270, tel);
      assertClose(proj.eastOffsetM, 0, 0.05, 'Center east offset');
      assertClose(proj.northOffsetM, 0, 0.05, 'Center north offset');
      assertClose(proj.lat, 13.01, 0.00001, 'Center lat');
      assertClose(proj.lon, 80.23, 0.00001, 'Center lon');
    });

    test('Georeferencing: oblique forward camera projects ground offset along yaw direction', () => {
      const base = {
        lat: 13.01,
        lon: 80.23,
        altMeters: 100,
        pitchDeg: -45,
        rollDeg: 0,
        focalLengthMm: 24,
        sensorWidthMm: 13.2,
        sensorHeightMm: 8.8,
        imageWidthPx: 960,
        imageHeightPx: 540
      };
      const northFacing = Georeferencing.projectPixelToGround(480, 270, { ...base, yawDeg: 0 });
      const eastFacing = Georeferencing.projectPixelToGround(480, 270, { ...base, yawDeg: 90 });
      assertClose(northFacing.northOffsetM, 100, 1.0, '45-deg pitch at 100m projects 100m North');
      assertClose(eastFacing.eastOffsetM, 100, 1.0, 'Yaw 90 projects 100m East');
    });

    test('Georeferencing: accuracy evaluator enforces 10 m target threshold', () => {
      const passEval = Georeferencing.evaluateGeoreferencingAccuracy([
        { id: '1', estimatedLat: 13.01, estimatedLon: 80.23, actualLat: 13.01003, actualLon: 80.23002 }
      ]);
      const failEval = Georeferencing.evaluateGeoreferencingAccuracy([
        { id: '2', estimatedLat: 13.01, estimatedLon: 80.23, actualLat: 13.01025, actualLon: 80.23025 }
      ]);
      assert(passEval.withinTarget === true && passEval.meanErrorM <= 10, 'Small offset should pass <= 10 m');
      assert(failEval.withinTarget === false && failEval.meanErrorM > 10, 'Large offset should exceed 10 m');
    });

    // --- 3. Routing Tests ---
    test('Routing: avoids blocked/flooded roads and chooses accessible detour', () => {
      const net = {
        nodes: [
          { id: 'A', lat: 13.0, lon: 80.0 },
          { id: 'B', lat: 13.001, lon: 80.0 },
          { id: 'C', lat: 13.001, lon: 80.001 },
          { id: 'D', lat: 13.0, lon: 80.001 }
        ],
        edges: [
          { from: 'A', to: 'D', status: 'flooded' },
          { from: 'A', to: 'B', status: 'clear' },
          { from: 'B', to: 'C', status: 'clear' },
          { from: 'C', to: 'D', status: 'clear' }
        ]
      };
      const route = Routing.findShortestAccessibleRoute(net, 'A', 'D');
      assert(route.reachable === true, 'Detour should be reachable');
      assert(route.nodeIds.join('->') === 'A->B->C->D', `Expected detour A->B->C->D, got ${route.nodeIds.join('->')}`);
      assert(route.blockedBypassCount === 1, 'Should count 1 blocked edge');
    });

    test('Routing: reports unreachable when all target edges are blocked', () => {
      const net = {
        nodes: [
          { id: 'A', lat: 13.0, lon: 80.0 },
          { id: 'B', lat: 13.001, lon: 80.0 }
        ],
        edges: [{ from: 'A', to: 'B', status: 'blocked' }]
      };
      const route = Routing.findShortestAccessibleRoute(net, 'A', 'B');
      assert(route.reachable === false, 'Isolated node must be unreachable');
    });

    // --- 4. Agent Pipeline & Allocation Tests ---
    test('Agents: full 5-agent pipeline scores critical life-safety zone highest and meets <=10m demo target', () => {
      const scenario = Samples.getScenario('flood_chennai');
      const res = Agents.runAgentPipeline({
        scenarioName: scenario.name,
        mediaLabel: scenario.name,
        isSimulatedMedia: true,
        telemetry: scenario.telemetry,
        detections: scenario.detections,
        zones: scenario.zones,
        roadNetwork: scenario.roadNetwork,
        facilities: scenario.facilities,
        groundTruthPoints: scenario.groundTruthPoints,
        availableResources: { rescueTeams: 1, boats: 1, ambulances: 1, clearingCrews: 1 }
      });

      assert(res.agentTrace.length === 5, 'Should record all 5 agents');
      assert(res.recommendations[0].id === 'ZONE-A', 'Zone A with trapped people should rank #1');
      assert(res.recommendations[0].urgency.factors.length >= 3, 'Should provide explainable scoring factors');
      assert(res.recommendations[1].resourceWarnings.length > 0, 'Exhausted pool should warn on lower priority zones');
      assert(res.accuracyReport.withinTarget === true, 'Calibrated scenario should satisfy <= 10 m MPE target');
    });

    // --- 5. Exporter Security & Format Tests ---
    test('Exporters: CSV neutralizes formula injection and escapes commas/quotes', () => {
      const csv = Exporters.detectionsToCsv([
        {
          id: '=CMD()',
          objectClass: 'Building, Damaged',
          severity: 'severe',
          confidence: 0.9,
          bbox: { x: 10, y: 20, w: 30, h: 40 },
          lat: 13.01,
          lon: 80.23,
          timestamp: '2026-12-01T00:00:00Z',
          zoneId: '+1+1',
          georefMode: 'Simulated'
        }
      ]);
      assert(csv.includes("'=CMD()"), 'Leading = must be neutralized with leading quote');
      assert(csv.includes("'+1+1"), 'Leading + must be neutralized with leading quote');
      assert(csv.includes('"Building, Damaged"'), 'Commas must be RFC-4180 quoted');
    });

    test('Exporters: GeoJSON produces valid FeatureCollection with [lon, lat] order', () => {
      const geojson = Exporters.detectionsToGeoJson([
        {
          id: 'D1',
          objectClass: 'Person',
          severity: 'critical',
          confidence: 0.92,
          bbox: { x: 1, y: 2, w: 3, h: 4 },
          lat: 13.011,
          lon: 80.236,
          timestamp: '2026-12-01T00:00:00Z'
        }
      ]);
      assert(geojson.type === 'FeatureCollection', 'Must be FeatureCollection');
      assert(geojson.features.length === 1, 'Must have 1 feature');
      const coords = geojson.features[0].geometry.coordinates;
      assert(coords[0] === 80.236 && coords[1] === 13.011, 'GeoJSON coordinates must be [lon, lat]');
      assert(geojson.features[0].properties.simulated === true, 'Must explicitly mark simulated=true');
    });

    // --- 6. Adaptive Upload Preview Tests ---
    test('Samples: adaptive upload preview varies bounding boxes by image pixels and binds active zones', () => {
      const makeTestCanvas = (leftEdge) => {
        const c = document.createElement('canvas');
        c.width = 160;
        c.height = 90;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(0, 0, 160, 90);
        // Strong high-edge checkerboard block on either left or right
        const bx = leftEdge ? 12 : 112;
        for (let y = 12; y < 52; y += 4) {
          for (let x = bx; x < bx + 36; x += 4) {
            ctx.fillStyle = ((x + y) / 4) % 2 === 0 ? '#ffffff' : '#000000';
            ctx.fillRect(x, y, 4, 4);
          }
        }
        // Water region at bottom-right or bottom-left
        ctx.fillStyle = '#0ea5e9';
        ctx.fillRect(leftEdge ? 90 : 10, 56, 60, 28);
        return c;
      };

      const canvasLeft = makeTestCanvas(true);
      const canvasRight = makeTestCanvas(false);
      const quakeZones = Samples.getScenario('quake_urban').zones;

      const detLeft = Samples.generateUploadedPreviewDetections(960, 540, 'a.jpg', false, canvasLeft, quakeZones);
      const detRight = Samples.generateUploadedPreviewDetections(960, 540, 'b.jpg', false, canvasRight, quakeZones);

      assert(detLeft[0].zoneId === 'ZONE-QA', `Expected active zone ZONE-QA, got ${detLeft[0].zoneId}`);
      assert(
        detLeft[0].bbox.x !== detRight[0].bbox.x,
        `Different images must produce distinct primary box X positions (${detLeft[0].bbox.x} vs ${detRight[0].bbox.x})`
      );
      assert(
        detLeft[2].objectClass === 'Flooded Area',
        `Water-dominant region should classify simulated region as Flooded Area, got ${detLeft[2].objectClass}`
      );
    });

    const results = [];
    for (const t of tests) {
      try {
        t.fn();
        results.push({ name: t.name, passed: true, error: null });
      } catch (err) {
        results.push({ name: t.name, passed: false, error: err.message });
      }
    }
    return results;
  }

  global.DisasterApp = global.DisasterApp || {};
  global.DisasterApp.runAllTests = runAllTests;
})(typeof window !== 'undefined' ? window : globalThis);
