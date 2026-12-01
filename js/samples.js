/**
 * Built-in Simulated Disaster Scenarios & Synthetic Multimodal Scene Renderers.
 * All scenarios, detections, and satellite/SAR overlays are clearly labelled as
 * simulated prototype demonstrations.
 */
(function (global) {
  'use strict';

  const Geo = global.DisasterApp && global.DisasterApp.Georeferencing;

  function buildScenarioCheckpoints(telemetry, detections, offsets) {
    return offsets
      .map((item) => {
        const det = detections.find((d) => d.id === item.detectionId);
        if (!det || !Geo) return null;
        const proj = Geo.projectPixelToGround(
          det.bbox.x + det.bbox.w / 2,
          det.bbox.y + det.bbox.h,
          telemetry
        );
        return {
          detectionId: item.detectionId,
          label: item.label,
          actualLat: Number((proj.lat + item.dLat).toFixed(6)),
          actualLon: Number((proj.lon + item.dLon).toFixed(6))
        };
      })
      .filter(Boolean);
  }

  const SCENARIOS = {
    flood_chennai: {
      id: 'flood_chennai',
      name: 'Chennai Urban Flood Response — Adyar–Kotturpuram Corridor (Simulated Demo)',
      disasterType: 'flood',
      demoAreaLabel: 'Simulated Chennai Demo Area: Adyar Riverbank & Kotturpuram Corridor (~13.0108° N, 80.2362° E)',
      subtitle: 'Simulated UAV Nadir Pass + Pre/Post Satellite + ISRO-style SAR Water Mask for Chennai Urban Flood Triage',
      telemetry: {
        lat: 13.0108,
        lon: 80.2362,
        altMeters: 140,
        pitchDeg: -85,
        yawDeg: 12,
        rollDeg: 0,
        focalLengthMm: 24,
        sensorWidthMm: 13.2,
        sensorHeightMm: 8.8,
        imageWidthPx: 960,
        imageHeightPx: 540
      },
      detections: [
        {
          id: 'DET-F01',
          objectClass: 'Person',
          severity: 'critical',
          confidence: 0.94,
          bbox: { x: 245, y: 215, w: 34, h: 52 },
          drift: { dx: 6, dy: 3 },
          timestamp: '2026-12-01T08:12:04Z',
          zoneId: 'ZONE-A',
          note: 'Simulated detection: stranded resident on Adyar riverbank rooftop edge'
        },
        {
          id: 'DET-F02',
          objectClass: 'Person',
          severity: 'critical',
          confidence: 0.91,
          bbox: { x: 292, y: 224, w: 32, h: 48 },
          drift: { dx: 5, dy: 2 },
          timestamp: '2026-12-01T08:12:04Z',
          zoneId: 'ZONE-A',
          note: 'Simulated detection: second resident signalling on flooded rooftop'
        },
        {
          id: 'DET-F03',
          objectClass: 'Building',
          severity: 'severe',
          confidence: 0.89,
          bbox: { x: 188, y: 170, w: 176, h: 138 },
          drift: { dx: 2, dy: 1 },
          timestamp: '2026-12-01T08:12:05Z',
          zoneId: 'ZONE-A',
          note: 'Simulated detection: residential ground floor inundated (~1.4 m floodwater)'
        },
        {
          id: 'DET-F04',
          objectClass: 'Vehicle',
          severity: 'severe',
          confidence: 0.88,
          bbox: { x: 560, y: 318, w: 86, h: 52 },
          drift: { dx: -8, dy: 4 },
          timestamp: '2026-12-01T08:12:07Z',
          zoneId: 'ZONE-B',
          note: 'Simulated detection: partially submerged commuter vehicle at canal underpass'
        },
        {
          id: 'DET-F05',
          objectClass: 'Flooded Area',
          severity: 'severe',
          confidence: 0.93,
          bbox: { x: 470, y: 265, w: 265, h: 175 },
          drift: { dx: 0, dy: 0 },
          timestamp: '2026-12-01T08:12:08Z',
          zoneId: 'ZONE-B',
          note: 'Simulated detection: Kotturpuram arterial junction waterlogged'
        },
        {
          id: 'DET-F06',
          objectClass: 'Road Blockage',
          severity: 'moderate',
          confidence: 0.85,
          bbox: { x: 705, y: 155, w: 118, h: 74 },
          drift: { dx: 3, dy: -2 },
          timestamp: '2026-12-01T08:12:10Z',
          zoneId: 'ZONE-C',
          note: 'Simulated detection: fallen tree and storm debris blocking eastbound feeder lane'
        }
      ],
      zones: [
        {
          id: 'ZONE-A',
          name: 'Adyar Riverbank Housing Cluster (Sim)',
          hazardType: 'flood',
          baseSeverity: 'critical',
          estimatedPopulation: 420,
          lat: 13.01105,
          lon: 80.23592
        },
        {
          id: 'ZONE-B',
          name: 'Kotturpuram Canal Underpass (Sim)',
          hazardType: 'flood',
          baseSeverity: 'severe',
          estimatedPopulation: 260,
          lat: 13.01052,
          lon: 80.23642
        },
        {
          id: 'ZONE-C',
          name: 'Sardar Patel Feeder Road (Sim)',
          hazardType: 'debris',
          baseSeverity: 'moderate',
          estimatedPopulation: 140,
          lat: 13.01125,
          lon: 80.23688
        }
      ],
      facilities: [
        { id: 'FAC-1', type: 'hospital', name: 'Kotturpuram Medical Post (Sim)', lat: 13.0094, lon: 80.2342 },
        { id: 'FAC-2', type: 'shelter', name: 'Adyar School Relief Camp (Sim)', lat: 13.0121, lon: 80.2345 },
        { id: 'FAC-3', type: 'ndrf', name: 'Chennai NDRF Boat Hub (Sim)', lat: 13.0098, lon: 80.2378 }
      ],
      roadNetwork: {
        nodes: [
          { id: 'N1', label: 'Medical Post Gate (Sim)', lat: 13.0094, lon: 80.2342 },
          { id: 'N2', label: 'Kotturpuram High Ground (Sim)', lat: 13.0108, lon: 80.2343 },
          { id: 'N3', label: 'Adyar Relief Camp (Sim)', lat: 13.0121, lon: 80.2345 },
          { id: 'N4', label: 'North Canal Bypass (Sim)', lat: 13.0120, lon: 80.2358 },
          { id: 'N5', label: 'Adyar Riverbank Dropoff (Sim)', lat: 13.01105, lon: 80.23592 },
          { id: 'N6', label: 'Canal Underpass Junction (Sim)', lat: 13.01052, lon: 80.23642 },
          { id: 'N7', label: 'Sardar Patel Feeder (Sim)', lat: 13.01125, lon: 80.23688 },
          { id: 'N8', label: 'Chennai NDRF Hub (Sim)', lat: 13.0098, lon: 80.2378 }
        ],
        edges: [
          { from: 'N1', to: 'N2', status: 'clear' },
          { from: 'N2', to: 'N3', status: 'clear' },
          { from: 'N3', to: 'N4', status: 'clear' },
          { from: 'N4', to: 'N5', status: 'caution' },
          { from: 'N2', to: 'N5', status: 'flooded' },
          { from: 'N5', to: 'N6', status: 'flooded' },
          { from: 'N1', to: 'N6', status: 'flooded' },
          { from: 'N4', to: 'N7', status: 'clear' },
          { from: 'N7', to: 'N8', status: 'clear' },
          { from: 'N6', to: 'N8', status: 'caution' }
        ]
      },
      checkpointOffsets: [
        { detectionId: 'DET-F01', label: 'GCP-1 Rooftop Person', dLat: 0.000028, dLon: -0.000018 },
        { detectionId: 'DET-F04', label: 'GCP-2 Stranded Vehicle', dLat: -0.000022, dLon: 0.000031 },
        { detectionId: 'DET-F06', label: 'GCP-3 Road Debris', dLat: 0.000019, dLon: 0.000024 }
      ]
    },

    cyclone_coast: {
      id: 'cyclone_coast',
      name: 'Cyclone Windfall & Power-Corridor Blockage',
      disasterType: 'cyclone',
      subtitle: 'Simulated UAV Oblique Sweep + Hyperspectral Vegetation Stress + Road Access Graph',
      telemetry: {
        lat: 12.9245,
        lon: 80.1912,
        altMeters: 160,
        pitchDeg: -75,
        yawDeg: 45,
        rollDeg: 2,
        focalLengthMm: 28,
        sensorWidthMm: 13.2,
        sensorHeightMm: 8.8,
        imageWidthPx: 960,
        imageHeightPx: 540
      },
      detections: [
        {
          id: 'DET-C01',
          objectClass: 'Building',
          severity: 'critical',
          confidence: 0.92,
          bbox: { x: 210, y: 150, w: 195, h: 140 },
          drift: { dx: 4, dy: -2 },
          timestamp: '2026-12-01T08:40:12Z',
          zoneId: 'ZONE-CA',
          note: 'Simulated detection: Primary Health Center roof sheet torn off'
        },
        {
          id: 'DET-C02',
          objectClass: 'Person',
          severity: 'critical',
          confidence: 0.90,
          bbox: { x: 432, y: 268, w: 30, h: 48 },
          drift: { dx: 7, dy: 2 },
          timestamp: '2026-12-01T08:40:14Z',
          zoneId: 'ZONE-CA',
          note: 'Simulated detection: stranded person near damaged clinic courtyard'
        },
        {
          id: 'DET-C03',
          objectClass: 'Road Blockage',
          severity: 'severe',
          confidence: 0.93,
          bbox: { x: 520, y: 310, w: 150, h: 85 },
          drift: { dx: -5, dy: 3 },
          timestamp: '2026-12-01T08:40:16Z',
          zoneId: 'ZONE-CB',
          note: 'Simulated detection: uprooted banyan & downed utility pole'
        },
        {
          id: 'DET-C04',
          objectClass: 'Vehicle',
          severity: 'moderate',
          confidence: 0.86,
          bbox: { x: 710, y: 210, w: 92, h: 54 },
          drift: { dx: -6, dy: 5 },
          timestamp: '2026-12-01T08:40:18Z',
          zoneId: 'ZONE-CB',
          note: 'Simulated detection: supply truck halted before blockage'
        }
      ],
      zones: [
        {
          id: 'ZONE-CA',
          name: 'Coastal Clinic & Ward 4',
          hazardType: 'structural',
          baseSeverity: 'critical',
          estimatedPopulation: 510,
          lat: 12.92485,
          lon: 80.19145
        },
        {
          id: 'ZONE-CB',
          name: 'Main Highway Corridor',
          hazardType: 'debris',
          baseSeverity: 'severe',
          estimatedPopulation: 180,
          lat: 12.92435,
          lon: 80.19192
        }
      ],
      facilities: [
        { id: 'FAC-C1', type: 'hospital', name: 'Regional Trauma Center', lat: 12.9231, lon: 80.1896 },
        { id: 'FAC-C2', type: 'ndrf', name: 'Civil Engineering Depot', lat: 12.9258, lon: 80.1928 }
      ],
      roadNetwork: {
        nodes: [
          { id: 'C1', label: 'Trauma Center', lat: 12.9231, lon: 80.1896 },
          { id: 'C2', label: 'South Junction', lat: 12.9235, lon: 80.1912 },
          { id: 'C3', label: 'Clinic Ward 4', lat: 12.92485, lon: 80.19145 },
          { id: 'C4', label: 'Blocked Highway', lat: 12.92435, lon: 80.19192 },
          { id: 'C5', label: 'North Ridge Road', lat: 12.9257, lon: 80.1908 },
          { id: 'C6', label: 'Engineering Depot', lat: 12.9258, lon: 80.1928 }
        ],
        edges: [
          { from: 'C1', to: 'C2', status: 'clear' },
          { from: 'C2', to: 'C4', status: 'blocked' },
          { from: 'C2', to: 'C3', status: 'blocked' },
          { from: 'C1', to: 'C5', status: 'clear' },
          { from: 'C5', to: 'C3', status: 'caution' },
          { from: 'C5', to: 'C6', status: 'clear' },
          { from: 'C6', to: 'C4', status: 'caution' }
        ]
      },
      checkpointOffsets: [
        { detectionId: 'DET-C01', label: 'GCP-1 Clinic Roof', dLat: 0.000031, dLon: -0.000021 },
        { detectionId: 'DET-C03', label: 'GCP-2 Highway Pole', dLat: -0.000025, dLon: 0.000019 }
      ]
    },

    quake_urban: {
      id: 'quake_urban',
      name: 'Seismic Structural Triage & Search Corridor',
      disasterType: 'earthquake',
      subtitle: 'Simulated Multi-Temporal Pre/Post Change Detection + Urban Search Routing',
      telemetry: {
        lat: 13.0604,
        lon: 80.2495,
        altMeters: 125,
        pitchDeg: -88,
        yawDeg: 0,
        rollDeg: 0,
        focalLengthMm: 24,
        sensorWidthMm: 13.2,
        sensorHeightMm: 8.8,
        imageWidthPx: 960,
        imageHeightPx: 540
      },
      detections: [
        {
          id: 'DET-Q01',
          objectClass: 'Building',
          severity: 'critical',
          confidence: 0.95,
          bbox: { x: 170, y: 145, w: 205, h: 165 },
          drift: { dx: 2, dy: 1 },
          timestamp: '2026-12-01T09:05:02Z',
          zoneId: 'ZONE-QA',
          note: 'Simulated detection: multi-storey facade collapse vs pre-event baseline'
        },
        {
          id: 'DET-Q02',
          objectClass: 'Person',
          severity: 'critical',
          confidence: 0.89,
          bbox: { x: 396, y: 266, w: 32, h: 48 },
          drift: { dx: 5, dy: -3 },
          timestamp: '2026-12-01T09:05:03Z',
          zoneId: 'ZONE-QA',
          note: 'Simulated detection: injured person outside collapsed entry'
        },
        {
          id: 'DET-Q03',
          objectClass: 'Road Blockage',
          severity: 'severe',
          confidence: 0.91,
          bbox: { x: 540, y: 210, w: 135, h: 95 },
          drift: { dx: -4, dy: 2 },
          timestamp: '2026-12-01T09:05:05Z',
          zoneId: 'ZONE-QB',
          note: 'Simulated detection: masonry rubble blocking cross street'
        },
        {
          id: 'DET-Q04',
          objectClass: 'Vehicle',
          severity: 'moderate',
          confidence: 0.84,
          bbox: { x: 705, y: 315, w: 94, h: 52 },
          drift: { dx: -7, dy: 0 },
          timestamp: '2026-12-01T09:05:07Z',
          zoneId: 'ZONE-QB',
          note: 'Simulated detection: vehicle trapped between debris piles'
        }
      ],
      zones: [
        {
          id: 'ZONE-QA',
          name: 'Old Market Apartment Block',
          hazardType: 'structural',
          baseSeverity: 'critical',
          estimatedPopulation: 640,
          lat: 13.06045,
          lon: 80.24938
        },
        {
          id: 'ZONE-QB',
          name: 'Station Link Road',
          hazardType: 'debris',
          baseSeverity: 'severe',
          estimatedPopulation: 210,
          lat: 13.06035,
          lon: 80.24982
        }
      ],
      facilities: [
        { id: 'FAC-Q1', type: 'hospital', name: 'Metro Emergency Hospital', lat: 13.0591, lon: 80.2481 },
        { id: 'FAC-Q2', type: 'ndrf', name: 'Fire & USAR Station', lat: 13.0616, lon: 80.2509 }
      ],
      roadNetwork: {
        nodes: [
          { id: 'Q1', label: 'Metro Hospital', lat: 13.0591, lon: 80.2481 },
          { id: 'Q2', label: 'West Avenue', lat: 13.0605, lon: 80.2482 },
          { id: 'Q3', label: 'Market Block', lat: 13.06045, lon: 80.24938 },
          { id: 'Q4', label: 'Station Link', lat: 13.06035, lon: 80.24982 },
          { id: 'Q5', label: 'Fire & USAR Station', lat: 13.0616, lon: 80.2509 }
        ],
        edges: [
          { from: 'Q1', to: 'Q2', status: 'clear' },
          { from: 'Q2', to: 'Q3', status: 'clear' },
          { from: 'Q3', to: 'Q4', status: 'blocked' },
          { from: 'Q4', to: 'Q5', status: 'caution' },
          { from: 'Q2', to: 'Q5', status: 'clear' }
        ]
      },
      checkpointOffsets: [
        { detectionId: 'DET-Q01', label: 'GCP-1 Collapsed Block', dLat: 0.000018, dLon: 0.000024 },
        { detectionId: 'DET-Q03', label: 'GCP-2 Rubble Pile', dLat: -0.000027, dLon: -0.000016 }
      ]
    }
  };

  function getScenario(id) {
    const base = SCENARIOS[id] || SCENARIOS.flood_chennai;
    return {
      ...base,
      telemetry: { ...base.telemetry },
      detections: base.detections.map((d) => ({ ...d, bbox: { ...d.bbox }, drift: { ...d.drift } })),
      zones: base.zones.map((z) => ({ ...z })),
      facilities: base.facilities.map((f) => ({ ...f })),
      roadNetwork: {
        nodes: base.roadNetwork.nodes.map((n) => ({ ...n })),
        edges: base.roadNetwork.edges.map((e) => ({ ...e }))
      },
      groundTruthPoints: buildScenarioCheckpoints(base.telemetry, base.detections, base.checkpointOffsets)
    };
  }

  /**
   * Renders a crisp synthetic aerial scene onto a 2D canvas for demo/pre-post/SAR modes.
   * Allows zero-network, deterministic video/frame playback without external media assets.
   */
  function drawSyntheticAerialScene(ctx, width, height, scenario, options = {}) {
    const mode = options.layerMode || 'post'; // 'post' | 'pre' | 'sar'
    const t = options.progress || 0; // 0..1 animation progress

    ctx.save();
    // Base ground texture
    if (mode === 'sar') {
      ctx.fillStyle = '#0d1520';
      ctx.fillRect(0, 0, width, height);
      // SAR radar speckle grid
      ctx.fillStyle = 'rgba(148, 163, 184, 0.09)';
      for (let gx = 0; gx < width; gx += 16) {
        for (let gy = 0; gy < height; gy += 16) {
          if (((gx * 13 + gy * 7) % 11) < 4) {
            ctx.fillRect(gx, gy, 3, 3);
          }
        }
      }
    } else {
      ctx.fillStyle = scenario.disasterType === 'flood' ? '#24342d' : '#2f3530';
      ctx.fillRect(0, 0, width, height);
    }

    // Subtle terrain parcels
    ctx.strokeStyle = mode === 'sar' ? 'rgba(56, 189, 248, 0.12)' : 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 1;
    for (let x = 60; x < width; x += 120) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = 60; y < height; y += 90) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    // Road arteries
    ctx.lineCap = 'round';
    ctx.strokeStyle = mode === 'sar' ? '#334155' : '#475569';
    ctx.lineWidth = 34;
    ctx.beginPath();
    ctx.moveTo(0, height * 0.64);
    ctx.lineTo(width, height * 0.56);
    ctx.stroke();

    ctx.lineWidth = 26;
    ctx.beginPath();
    ctx.moveTo(width * 0.62, 0);
    ctx.lineTo(width * 0.56, height);
    ctx.stroke();

    // Dashed road markings
    ctx.strokeStyle = mode === 'sar' ? '#64748b' : '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.setLineDash([14, 14]);
    ctx.beginPath();
    ctx.moveTo(0, height * 0.64);
    ctx.lineTo(width, height * 0.56);
    ctx.stroke();
    ctx.setLineDash([]);

    // Water / flood inundation zone (only in post or sar for flood, lighter in pre)
    if (scenario.disasterType === 'flood' && mode !== 'pre') {
      const pulse = Math.sin(t * Math.PI * 2) * 4;
      ctx.fillStyle = mode === 'sar' ? 'rgba(6, 182, 212, 0.45)' : 'rgba(30, 96, 145, 0.62)';
      ctx.beginPath();
      ctx.ellipse(width * 0.58, height * 0.64, 210 + pulse, 105 + pulse * 0.5, -0.1, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = mode === 'sar' ? 'rgba(14, 165, 233, 0.35)' : 'rgba(38, 114, 168, 0.5)';
      ctx.beginPath();
      ctx.ellipse(width * 0.28, height * 0.47, 130, 82, 0.15, 0, Math.PI * 2);
      ctx.fill();
    }

    // Buildings
    const buildings = [
      { x: 194, y: 176, w: 164, h: 126, damaged: mode !== 'pre' },
      { x: 90, y: 90, w: 80, h: 64, damaged: false },
      { x: 400, y: 92, w: 112, h: 74, damaged: false },
      { x: 760, y: 340, w: 120, h: 86, damaged: false }
    ];

    for (const b of buildings) {
      ctx.fillStyle = mode === 'sar' ? '#94a3b8' : '#64748b';
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.fillStyle = mode === 'sar' ? '#cbd5e1' : '#475569';
      ctx.fillRect(b.x + 8, b.y + 8, b.w - 16, b.h - 16);
      if (b.damaged) {
        ctx.fillStyle = mode === 'sar' ? 'rgba(248, 113, 113, 0.55)' : 'rgba(220, 38, 38, 0.35)';
        ctx.beginPath();
        ctx.moveTo(b.x + 15, b.y + 18);
        ctx.lineTo(b.x + b.w * 0.65, b.y + 30);
        ctx.lineTo(b.x + b.w * 0.48, b.y + b.h - 20);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Moving UAV scanline indicator when playing
    if (options.isPlaying) {
      const scanY = (t * height) % height;
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, scanY);
      ctx.lineTo(width, scanY);
      ctx.stroke();
    }

    // Draw simulated object glyphs matching detection positions
    const shiftX = Math.sin(t * Math.PI * 2);
    for (const det of scenario.detections) {
      const x = det.bbox.x + (det.drift ? det.drift.dx * shiftX : 0);
      const y = det.bbox.y + (det.drift ? det.drift.dy * shiftX : 0);
      if (det.objectClass === 'Person') {
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(x + det.bbox.w / 2, y + 14, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(x + det.bbox.w / 2 - 5, y + 22, 10, 18);
      } else if (det.objectClass === 'Vehicle') {
        ctx.fillStyle = mode === 'sar' ? '#e2e8f0' : '#f8fafc';
        ctx.fillRect(x + 8, y + 10, det.bbox.w - 16, det.bbox.h - 20);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(x + 20, y + 15, det.bbox.w - 40, det.bbox.h - 30);
      } else if (det.objectClass === 'Road Blockage' && mode !== 'pre') {
        ctx.fillStyle = '#78350f';
        ctx.fillRect(x + 10, y + 16, det.bbox.w - 20, det.bbox.h - 32);
        ctx.fillStyle = '#166534';
        ctx.beginPath();
        ctx.arc(x + det.bbox.w * 0.35, y + det.bbox.h * 0.45, 22, 0, Math.PI * 2);
        ctx.arc(x + det.bbox.w * 0.65, y + det.bbox.h * 0.55, 20, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  function hashString(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  /**
   * Lightweight pixel-grid heuristic analyzer for uploaded images/video frames.
   * Finds real high-edge structural areas, water-like areas, and contrasting accents
   * inside the drawn media rectangle so each uploaded photo gets distinct boxes.
   * NOTE: This is a deterministic visual heuristic, NOT deep-learning inference.
   */
  function analyzeMediaRegions(mediaEl, canvasW, canvasH) {
    if (typeof document === 'undefined' || !mediaEl) return null;
    try {
      const aw = 96;
      const ah = 54;
      const off = document.createElement('canvas');
      off.width = aw;
      off.height = ah;
      const ctx = off.getContext('2d');
      if (!ctx) return null;

      const srcW = mediaEl.naturalWidth || mediaEl.videoWidth || canvasW;
      const srcH = mediaEl.naturalHeight || mediaEl.videoHeight || canvasH;
      if (!srcW || !srcH) return null;

      const scale = Math.min(aw / srcW, ah / srcH);
      const dw = srcW * scale;
      const dh = srcH * scale;
      const dx = (aw - dw) / 2;
      const dy = (ah - dh) / 2;

      ctx.fillStyle = '#090d16';
      ctx.fillRect(0, 0, aw, ah);
      ctx.drawImage(mediaEl, dx, dy, dw, dh);

      const data = ctx.getImageData(0, 0, aw, ah).data;
      const cols = 12;
      const rows = 7;
      const cellW = aw / cols;
      const cellH = ah / rows;
      const cells = [];

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x0 = Math.floor(c * cellW);
          const y0 = Math.floor(r * cellH);
          const x1 = Math.min(aw - 1, Math.floor((c + 1) * cellW));
          const y1 = Math.min(ah - 1, Math.floor((r + 1) * cellH));

          // Skip letterbox border cells outside the actual media
          const cx = (x0 + x1) / 2;
          const cy = (y0 + y1) / 2;
          if (cx < dx + 1 || cx > dx + dw - 1 || cy < dy + 1 || cy > dy + dh - 1) {
            continue;
          }

          let edgeSum = 0;
          let satSum = 0;
          let waterCount = 0;
          let warmCount = 0;
          let count = 0;

          for (let y = y0; y < y1; y++) {
            for (let x = x0; x < x1; x++) {
              const idx = (y * aw + x) * 4;
              const R = data[idx];
              const G = data[idx + 1];
              const B = data[idx + 2];
              const luma = 0.299 * R + 0.587 * G + 0.114 * B;

              const idxR = (y * aw + Math.min(aw - 1, x + 1)) * 4;
              const lumaR = 0.299 * data[idxR] + 0.587 * data[idxR + 1] + 0.114 * data[idxR + 2];
              const idxD = (Math.min(ah - 1, y + 1) * aw + x) * 4;
              const lumaD = 0.299 * data[idxD] + 0.587 * data[idxD + 1] + 0.114 * data[idxD + 2];

              edgeSum += Math.abs(luma - lumaR) + Math.abs(luma - lumaD);
              const maxC = Math.max(R, G, B);
              const minC = Math.min(R, G, B);
              const sat = maxC > 0 ? (maxC - minC) / maxC : 0;
              satSum += sat;

              if (B > R + 10 && B >= G - 6 && luma < 195) {
                waterCount += 1;
              }
              if ((R > B + 28 && sat > 0.28) || (luma > 185 && sat > 0.2)) {
                warmCount += 1;
              }
              count += 1;
            }
          }

          if (count === 0) continue;
          cells.push({
            r,
            c,
            edge: edgeSum / count,
            sat: satSum / count,
            waterRatio: waterCount / count,
            warmRatio: warmCount / count,
            nx: x0 / aw,
            ny: y0 / ah,
            nw: (x1 - x0) / aw,
            nh: (y1 - y0) / ah
          });
        }
      }

      if (cells.length === 0) return null;

      // 1. Highest edge-energy region -> Building / Structural area (prefer upper/mid rows)
      const structSorted = [...cells].sort((a, b) => b.edge - a.edge);
      const structCell = structSorted[0];

      // 2. Highest warm/salient foreground accent away from struct center -> Person
      const personSorted = [...cells].sort((a, b) => {
        const distA = Math.hypot(a.c - structCell.c, a.r - structCell.r);
        const distB = Math.hypot(b.c - structCell.c, b.r - structCell.r);
        const scoreA = a.warmRatio * 55 + a.edge * 0.45 + (a.r >= 2 ? 8 : 0) + (distA >= 2 ? 12 : 0);
        const scoreB = b.warmRatio * 55 + b.edge * 0.45 + (b.r >= 2 ? 8 : 0) + (distB >= 2 ? 12 : 0);
        return scoreB - scoreA;
      });
      const personCell = personSorted[0];

      // 3. Water-rich region (Flooded Area) OR secondary road/vehicle cluster away from both
      const waterCells = cells.filter((c) => c.waterRatio >= 0.35 && c.r >= 2);
      const isFloodLikely = waterCells.length >= Math.max(3, Math.floor(cells.length * 0.1));
      const thirdSorted = [...cells].sort((a, b) => {
        const dA = Math.min(
          Math.hypot(a.c - structCell.c, a.r - structCell.r),
          Math.hypot(a.c - personCell.c, a.r - personCell.r)
        );
        const dB = Math.min(
          Math.hypot(b.c - structCell.c, b.r - structCell.r),
          Math.hypot(b.c - personCell.c, b.r - personCell.r)
        );
        const sA = (isFloodLikely ? a.waterRatio * 80 : a.edge * 0.7 + a.sat * 25) + (dA >= 2 ? 14 : 0);
        const sB = (isFloodLikely ? b.waterRatio * 80 : b.edge * 0.7 + b.sat * 25) + (dB >= 2 ? 14 : 0);
        return sB - sA;
      });
      const thirdCell = thirdSorted[0];

      const clampBox = (x, y, w, h) => ({
        x: Math.max(8, Math.min(canvasW - w - 8, Math.round(x))),
        y: Math.max(8, Math.min(canvasH - h - 8, Math.round(y))),
        w: Math.round(w),
        h: Math.round(h)
      });

      return {
        primaryBox: clampBox(
          structCell.nx * canvasW - canvasW * 0.06,
          structCell.ny * canvasH - canvasH * 0.05,
          canvasW * 0.24,
          canvasH * 0.27
        ),
        personBox: clampBox(
          personCell.nx * canvasW,
          personCell.ny * canvasH,
          canvasW * 0.06,
          canvasH * 0.13
        ),
        thirdBox: clampBox(
          thirdCell.nx * canvasW - canvasW * 0.04,
          thirdCell.ny * canvasH - canvasH * 0.03,
          canvasW * (isFloodLikely ? 0.24 : 0.14),
          canvasH * (isFloodLikely ? 0.2 : 0.12)
        ),
        thirdClass: isFloodLikely ? 'Flooded Area' : 'Vehicle',
        thirdSeverity: isFloodLikely ? 'severe' : 'moderate'
      };
    } catch (_err) {
      return null;
    }
  }

  /**
   * Generates deterministic heuristic preview detections for user-uploaded images/videos.
   * Adapts bounding boxes to actual pixel regions when mediaEl is supplied (with a
   * filename-seeded fallback), and binds to the active scenario's zone IDs.
   * Explicitly tagged as simulated demo detections (NOT real ML inference).
   */
  function generateUploadedPreviewDetections(width, height, filename, isVideo, mediaEl, zones) {
    const w = width || 960;
    const h = height || 540;
    const ts = new Date().toISOString();
    const safeZones = Array.isArray(zones) && zones.length > 0 ? zones : [{ id: 'ZONE-A' }, { id: 'ZONE-B' }];
    const primaryZoneId = safeZones[0].id;
    const secondaryZoneId = (safeZones[1] || safeZones[0]).id;

    const analyzed = analyzeMediaRegions(mediaEl, w, h);
    const seed = hashString(String(filename || 'upload'));
    const jitterA = ((seed % 19) - 9) / 100;
    const jitterB = (((seed >> 5) % 19) - 9) / 100;

    const box1 = analyzed
      ? analyzed.primaryBox
      : {
          x: Math.round(w * (0.18 + jitterA * 0.5)),
          y: Math.round(h * (0.22 + jitterB * 0.4)),
          w: Math.round(w * 0.22),
          h: Math.round(h * 0.26)
        };
    const box2 = analyzed
      ? analyzed.personBox
      : {
          x: Math.round(w * (0.46 - jitterB * 0.6)),
          y: Math.round(h * (0.45 + jitterA * 0.5)),
          w: Math.round(w * 0.06),
          h: Math.round(h * 0.12)
        };
    const box3 = analyzed
      ? analyzed.thirdBox
      : {
          x: Math.round(w * (0.62 + jitterB * 0.5)),
          y: Math.round(h * (0.56 - jitterA * 0.4)),
          w: Math.round(w * 0.14),
          h: Math.round(h * 0.12)
        };

    const modeTag = analyzed
      ? 'Simulated pixel-region heuristic preview'
      : 'Simulated placeholder preview';

    return [
      {
        id: 'SIM-U01',
        objectClass: 'Building',
        severity: 'severe',
        confidence: 0.81,
        bbox: box1,
        drift: { dx: 4, dy: 2 },
        timestamp: ts,
        zoneId: primaryZoneId,
        note: `${modeTag} on "${filename}" (${isVideo ? 'video' : 'image'}) — high-edge structural region (not real ML inference)`
      },
      {
        id: 'SIM-U02',
        objectClass: 'Person',
        severity: 'critical',
        confidence: 0.78,
        bbox: box2,
        drift: { dx: 6, dy: -2 },
        timestamp: ts,
        zoneId: primaryZoneId,
        note: `${modeTag} — contrasting foreground region (not real ML inference)`
      },
      {
        id: 'SIM-U03',
        objectClass: analyzed ? analyzed.thirdClass : 'Vehicle',
        severity: analyzed ? analyzed.thirdSeverity : 'moderate',
        confidence: 0.75,
        bbox: box3,
        drift: { dx: -5, dy: 2 },
        timestamp: ts,
        zoneId: secondaryZoneId,
        note: `${modeTag} — secondary surface/object region (not real ML inference)`
      }
    ];
  }

  const api = {
    SCENARIOS,
    getScenario,
    drawSyntheticAerialScene,
    generateUploadedPreviewDetections
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  global.DisasterApp = global.DisasterApp || {};
  global.DisasterApp.Samples = api;
})(typeof window !== 'undefined' ? window : globalThis);
