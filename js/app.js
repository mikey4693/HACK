/**
 * Main UI Controller for AEGIS-AI Disaster Assessment Prototype.
 * Uses safe DOM creation (.textContent) everywhere to avoid XSS risks.
 */
(function (global) {
  'use strict';

  const { Validation, Samples, Agents, Exporters, MediaViewer, TacticalMapView } = global.DisasterApp;

  const state = {
    scenarioId: 'flood_chennai',
    scenario: null,
    isCustomUpload: false,
    mediaLabel: '',
    objectUrl: null,
    activeDetections: [],
    pipelineResult: null,
    selectedDetectionId: null
  };

  let mediaViewer = null;
  let mapView = null;

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function setStatus(message, type = 'info') {
    const banner = document.getElementById('status-banner');
    banner.textContent = message;
    banner.className = 'status-box' + (type === 'error' ? ' error' : type === 'success' ? ' success' : '');
  }

  function readResources() {
    return {
      rescueTeams: Number(document.getElementById('res-teams').value) || 0,
      boats: Number(document.getElementById('res-boats').value) || 0,
      ambulances: Number(document.getElementById('res-ambulances').value) || 0,
      clearingCrews: Number(document.getElementById('res-clearing').value) || 0
    };
  }

  function populateTelemetryForm(tel) {
    document.getElementById('tel-lat').value = tel.lat;
    document.getElementById('tel-lon').value = tel.lon;
    document.getElementById('tel-alt').value = tel.altMeters;
    document.getElementById('tel-pitch').value = tel.pitchDeg;
    document.getElementById('tel-yaw').value = tel.yawDeg;
    document.getElementById('tel-focal').value = tel.focalLengthMm;
  }

  function loadScenario(scenarioId) {
    cleanupObjectUrl();
    state.scenarioId = scenarioId;
    state.scenario = Samples.getScenario(scenarioId);
    state.isCustomUpload = false;
    state.mediaLabel = state.scenario.name;
    state.activeDetections = state.scenario.detections;
    state.selectedDetectionId = null;

    populateTelemetryForm(state.scenario.telemetry);
    const focusNote = document.getElementById('scenario-focus-note');
    if (focusNote) {
      focusNote.textContent =
        state.scenario.demoAreaLabel ||
        `Simulated Demo Scenario: ${state.scenario.name} (${state.scenario.subtitle})`;
    }
    mediaViewer.useSyntheticMode();
    document.getElementById('play-toggle-btn').textContent = 'Play UAV Sweep';
    document.getElementById('timeline-scrubber').value = 0;

    runAssessmentPipeline();
    setStatus(`Loaded simulated scenario: ${state.scenario.name}`, 'success');
  }

  // Release the previous preview URL before replacing media to avoid retaining large uploads.
  function cleanupObjectUrl() {
    if (state.objectUrl) {
      URL.revokeObjectURL(state.objectUrl);
      state.objectUrl = null;
    }
  }

  // Coordinate the existing assessment stages and keep the UI state in sync.
  function runAssessmentPipeline() {
    const result = Agents.runAgentPipeline({
      scenarioName: state.scenario.name,
      mediaLabel: state.mediaLabel,
      isSimulatedMedia: !state.isCustomUpload,
      telemetry: state.scenario.telemetry,
      detections: state.activeDetections,
      zones: state.scenario.zones,
      roadNetwork: state.scenario.roadNetwork,
      facilities: state.scenario.facilities,
      groundTruthPoints: state.isCustomUpload ? [] : state.scenario.groundTruthPoints,
      availableResources: readResources()
    });

    state.pipelineResult = result;
    mediaViewer.setScenario(state.scenario, result.georeferencedDetections);
    mapView.setData(state.scenario, result);
    renderDashboard();
  }

  function renderDashboard() {
    const res = state.pipelineResult;
    if (!res) return;

    // KPIs
    document.getElementById('kpi-detections').textContent = String(res.georeferencedDetections.length);
    document.getElementById('kpi-detections-sub').textContent = state.isCustomUpload
      ? 'Live detection not implemented on uploads'
      : 'Simulated scenario detections';

    const criticalCount = res.georeferencedDetections.filter(
      (d) => d.severity === 'critical' || d.severity === 'severe'
    ).length;
    document.getElementById('kpi-critical').textContent = String(criticalCount);

    const acc = res.accuracyReport;
    const mpeEl = document.getElementById('kpi-mpe');
    const mpeSub = document.getElementById('kpi-mpe-sub');
    const accBadge = document.getElementById('accuracy-badge');
    const telNote = document.getElementById('telemetry-note');

    if (acc.count === 0) {
      mpeEl.textContent = 'Unverified';
      mpeSub.textContent = 'No ground-truth checkpoints';
      accBadge.textContent = 'Unverified Telemetry';
      accBadge.className = 'badge badge-moderate';
      telNote.textContent =
        'Custom upload uses entered UAV GNSS + camera intrinsics for projection; coordinates are unverified until ground-truth checkpoints are supplied.';
    } else {
      mpeEl.textContent = `${acc.meanErrorM} m`;
      mpeSub.textContent = acc.withinTarget
        ? `PASS (<= ${acc.targetMetres} m target)`
        : `EXCEEDS ${acc.targetMetres} m target`;
      accBadge.textContent = acc.withinTarget
        ? `MPE ${acc.meanErrorM} m (PASS <= 10 m)`
        : `MPE ${acc.meanErrorM} m (NEEDS CALIBRATION)`;
      accBadge.className = `badge ${acc.withinTarget ? 'badge-pass' : 'badge-critical'}`;
      telNote.textContent = `Evaluated against ${acc.count} simulated ground-truth checkpoint(s). Min offset: ${acc.minErrorM} m, Max offset: ${acc.maxErrorM} m.`;
    }

    const top = res.recommendations[0];
    document.getElementById('kpi-top-zone').textContent = top ? top.name : '--';
    document.getElementById('kpi-top-score').textContent = top
      ? `Urgency ${top.urgency.score}/100 (${top.urgency.level})`
      : 'No active zones';

    renderAgents(res.agentTrace);
    renderRecommendations(res.recommendations);
    renderDetectionsTable();
  }

  function renderAgents(trace) {
    const grid = document.getElementById('agents-grid');
    grid.replaceChildren();
    for (const agent of trace) {
      const card = el('article', 'agent-card');
      const heading = el('h3', '', agent.name);
      const badge = el('span', 'badge badge-info', agent.mode);
      const summary = el('p', '', agent.summary);
      const list = el('ul');
      for (const item of agent.details || []) {
        list.appendChild(el('li', '', item));
      }
      card.append(heading, badge, summary, list);
      grid.appendChild(card);
    }
  }

  function renderRecommendations(recs) {
    const grid = document.getElementById('recommendations-grid');
    grid.replaceChildren();
    for (const rec of recs) {
      const card = el('article', 'rec-card');
      const top = el('div', 'rec-top');
      const title = el('h3', '', `#${rec.rank} ${rec.name}`);
      title.style.margin = '0';
      title.style.fontSize = '0.98rem';

      const sevClass =
        rec.urgency.level === 'Critical'
          ? 'badge-critical'
          : rec.urgency.level === 'High'
            ? 'badge-high'
            : rec.urgency.level === 'Moderate'
              ? 'badge-moderate'
              : 'badge-low';
      const badge = el('span', `badge ${sevClass}`, `${rec.urgency.level} (${rec.urgency.score}/100)`);
      const simTag = el('span', 'badge badge-info', 'Simulated Plan');
      const badgesWrap = el('div', 'btn-group');
      badgesWrap.append(simTag, badge);
      top.append(title, badgesWrap);

      const routeText =
        rec.routeInfo && rec.routeInfo.reachable
          ? `Simulated Route from ${rec.routeInfo.facility.name}: ${rec.routeInfo.totalDistanceM} m (~${rec.routeInfo.etaMinutes} min ETA)`
          : `All simulated road links blocked — dispatch boat or aerial team from ${rec.routeInfo && rec.routeInfo.facility ? rec.routeInfo.facility.name : 'nearest hub'}`;
      const routeP = el('p', '', routeText);
      routeP.style.fontSize = '0.84rem';
      routeP.style.margin = '0.5rem 0';

      const factorsTitle = el('strong', '', 'Explainable Urgency Breakdown:');
      factorsTitle.style.fontSize = '0.8rem';
      const ul = el('ul', 'rec-factors');
      for (const f of rec.urgency.factors) {
        ul.appendChild(el('li', '', `+${f.points} pts — ${f.label}: ${f.detail}`));
      }

      const unitsP = el(
        'p',
        '',
        `Recommended Dispatch: ${rec.assignedUnits.length ? rec.assignedUnits.join(' • ') : 'Queued (no free units in pool)'}`
      );
      unitsP.style.fontSize = '0.84rem';
      unitsP.style.fontWeight = '600';
      unitsP.style.margin = '0.4rem 0 0';

      card.append(top, routeP, factorsTitle, ul, unitsP);

      for (const warn of rec.resourceWarnings || []) {
        const w = el('p', '', `Note: ${warn}`);
        w.style.fontSize = '0.78rem';
        w.style.color = '#fde047';
        w.style.margin = '0.35rem 0 0';
        card.appendChild(w);
      }

      grid.appendChild(card);
    }
  }

  // Rebuild from the current pipeline result so filters and keyboard selection stay in sync.
  function renderDetectionsTable() {
    const tbody = document.getElementById('detections-tbody');
    tbody.replaceChildren();
    if (!state.pipelineResult) return;

    const classFilter = document.getElementById('filter-class').value;
    const query = document.getElementById('filter-search').value.trim().toLowerCase();

    const filtered = state.pipelineResult.georeferencedDetections.filter((det) => {
      if (classFilter !== 'all' && det.objectClass !== classFilter) return false;
      if (query) {
        const hay = `${det.id} ${det.objectClass} ${det.zoneId || ''} ${det.note || ''}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    if (filtered.length === 0) {
      const tr = el('tr');
      const emptyMsg =
        state.isCustomUpload && state.activeDetections.length === 0
          ? 'Live object detection is not implemented for custom uploads. Reset to a built-in demo scenario to inspect simulated detection records.'
          : 'No detections match the current filter.';
      const td = el('td', '', emptyMsg);
      td.colSpan = 8;
      tr.appendChild(td);
      tbody.appendChild(tr);
      return;
    }

    for (const det of filtered) {
      const tr = el('tr', det.id === state.selectedDetectionId ? 'selected' : '');
      tr.tabIndex = 0;
      tr.setAttribute('aria-label', `Select detection ${det.id} ${det.objectClass}`);

      const selectRow = () => selectDetection(det.id);
      tr.addEventListener('click', selectRow);
      tr.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          selectRow();
        }
      });

      const sevBadge = el('span', `badge badge-${det.severity}`, det.severity);
      const tdSev = el('td');
      tdSev.appendChild(sevBadge);

      tr.append(
        el('td', '', det.id),
        el('td', '', det.objectClass),
        tdSev,
        el('td', '', `${Math.round((det.confidence || 0) * 100)}%`),
        el('td', '', `[${det.bbox.x}, ${det.bbox.y}, ${det.bbox.w}, ${det.bbox.h}]`),
        el('td', '', `${det.lat.toFixed(5)}, ${det.lon.toFixed(5)}`),
        el('td', '', det.timestamp),
        el('td', '', det.georefMode)
      );
      tbody.appendChild(tr);
    }
  }

  function selectDetection(id) {
    state.selectedDetectionId = id;
    mediaViewer.setSelectedDetection(id);
    mapView.setSelectedDetection(id);
    renderDetectionsTable();
    const det =
      state.pipelineResult && state.pipelineResult.georeferencedDetections.find((d) => d.id === id);
    if (det) {
      setStatus(`Selected ${det.id} (${det.objectClass}, ${det.severity}) at ${det.lat}, ${det.lon}. ${det.note || ''}`);
    }
  }

  async function handleFileUpload(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;

    try {
      const slice = file.slice(0, 16);
      const buffer = await slice.arrayBuffer();
      const headerBytes = new Uint8Array(buffer);
      const check = Validation.validateMediaFile(
        { name: file.name, size: file.size, type: file.type },
        headerBytes
      );

      if (!check.valid) {
        setStatus(`Upload rejected: ${check.errors.join(' ')}`, 'error');
        event.target.value = '';
        return;
      }

      cleanupObjectUrl();
      const url = URL.createObjectURL(file);
      state.objectUrl = url;
      state.isCustomUpload = true;
      state.mediaLabel = check.sanitizedName;

      if (check.kind === 'image') {
        const img = new Image();
        img.onload = () => {
          state.activeDetections = [];
          state.selectedDetectionId = null;
          mediaViewer.useUploadedImage(img);
          document.getElementById('play-toggle-btn').textContent = 'Play UAV Sweep';
          runAssessmentPipeline();
          setStatus(
            `Validated image "${check.sanitizedName}". Live object detection is not implemented in this browser prototype — displaying uploaded image without fabricated detections.`,
            'success'
          );
        };
        img.onerror = () => {
          cleanupObjectUrl();
          setStatus('Image file could not be decoded by the browser.', 'error');
        };
        img.src = url;
      } else {
        const video = document.createElement('video');
        video.muted = true;
        video.playsInline = true;
        video.loop = true;
        video.onloadeddata = () => {
          state.activeDetections = [];
          state.selectedDetectionId = null;
          mediaViewer.useUploadedVideo(video);
          runAssessmentPipeline();
          setStatus(
            `Validated video "${check.sanitizedName}". Live object detection is not implemented in this browser prototype — press Play to preview your uploaded video without fabricated detections.`,
            'success'
          );
        };
        video.onerror = () => {
          cleanupObjectUrl();
          setStatus('Video file format could not be decoded by this browser.', 'error');
        };
        video.src = url;
      }
    } catch (err) {
      setStatus(`Failed to read uploaded file: ${err.message}`, 'error');
    }
  }

  function triggerDownload(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function bindEvents() {
    document.getElementById('scenario-select').addEventListener('change', (e) => {
      loadScenario(e.target.value);
    });

    document.getElementById('media-upload').addEventListener('change', handleFileUpload);

    document.getElementById('reset-demo-btn').addEventListener('click', () => {
      document.getElementById('media-upload').value = '';
      loadScenario(document.getElementById('scenario-select').value);
    });

    document.getElementById('run-pipeline-btn').addEventListener('click', () => {
      runAssessmentPipeline();
      setStatus('Re-ran 5-agent coordination pipeline with current telemetry and resource pool.', 'success');
    });

    // Layer modes
    const layerBtns = [
      { id: 'layer-post-btn', mode: 'post' },
      { id: 'layer-pre-btn', mode: 'pre' },
      { id: 'layer-sar-btn', mode: 'sar' }
    ];
    for (const item of layerBtns) {
      document.getElementById(item.id).addEventListener('click', () => {
        for (const b of layerBtns) {
          document.getElementById(b.id).setAttribute('aria-pressed', String(b.id === item.id));
        }
        mediaViewer.setLayerMode(item.mode);
      });
    }

    document.getElementById('play-toggle-btn').addEventListener('click', (e) => {
      const playing = mediaViewer.togglePlayback();
      e.target.textContent = playing ? 'Pause Sweep' : 'Play UAV Sweep';
    });

    document.getElementById('timeline-scrubber').addEventListener('input', (e) => {
      mediaViewer.setProgress(Number(e.target.value) / 100);
    });

    document.getElementById('toggle-boxes-cb').addEventListener('change', (e) => {
      mediaViewer.setShowBoxes(e.target.checked);
    });

    // Map controls
    document.getElementById('map-zoom-in').addEventListener('click', () => mapView.adjustZoom(1.25));
    document.getElementById('map-zoom-out').addEventListener('click', () => mapView.adjustZoom(0.8));
    document.getElementById('map-reset').addEventListener('click', () => mapView.resetView());
    document.getElementById('map-sar-cb').addEventListener('change', (e) => mapView.setSarOverlay(e.target.checked));
    document.getElementById('map-routes-cb').addEventListener('change', (e) => mapView.setShowRoutes(e.target.checked));

    // Telemetry form
    document.getElementById('telemetry-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const check = Validation.validateCameraTelemetry({
        ...state.scenario.telemetry,
        lat: document.getElementById('tel-lat').value,
        lon: document.getElementById('tel-lon').value,
        altMeters: document.getElementById('tel-alt').value,
        pitchDeg: document.getElementById('tel-pitch').value,
        yawDeg: document.getElementById('tel-yaw').value,
        focalLengthMm: document.getElementById('tel-focal').value
      });

      if (!check.valid) {
        setStatus(`Telemetry validation error: ${check.errors.join(' ')}`, 'error');
        return;
      }

      state.scenario.telemetry = check.sanitized;
      runAssessmentPipeline();
      setStatus('Applied updated UAV GNSS and camera parameters; recalculated georeferencing and MPE.', 'success');
    });

    // Resource changes
    for (const id of ['res-teams', 'res-boats', 'res-ambulances', 'res-clearing']) {
      document.getElementById(id).addEventListener('change', () => runAssessmentPipeline());
    }

    // Table filters
    document.getElementById('filter-class').addEventListener('change', renderDetectionsTable);
    document.getElementById('filter-search').addEventListener('input', renderDetectionsTable);

    // Exports
    document.getElementById('export-csv-btn').addEventListener('click', () => {
      if (!state.pipelineResult) return;
      const csv = Exporters.detectionsToCsv(state.pipelineResult.georeferencedDetections, {
        scenarioName: state.scenario.name
      });
      triggerDownload('disaster-detections.csv', csv, 'text/csv;charset=utf-8');
      setStatus('Exported georeferenced detections to disaster-detections.csv.', 'success');
    });

    document.getElementById('export-geojson-btn').addEventListener('click', () => {
      if (!state.pipelineResult) return;
      const geojson = Exporters.detectionsToGeoJson(
        state.pipelineResult.georeferencedDetections,
        state.pipelineResult.recommendations,
        { scenarioName: state.scenario.name, generatedAt: state.pipelineResult.generatedAt }
      );
      triggerDownload(
        'disaster-assessment.geojson',
        JSON.stringify(geojson, null, 2),
        'application/geo+json;charset=utf-8'
      );
      setStatus('Exported georeferenced detections and recommended routes to disaster-assessment.geojson.', 'success');
    });

    document.getElementById('export-png-btn').addEventListener('click', () => {
      const dataUrl = mediaViewer.exportSnapshotDataUrl();
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = 'annotated-uav-frame.png';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setStatus('Downloaded annotated UAV snapshot (annotated-uav-frame.png).', 'success');
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    mediaViewer = new MediaViewer(document.getElementById('media-canvas'), {
      onSelectDetection: (det) => selectDetection(det.id),
      onProgress: (p) => {
        const scrubber = document.getElementById('timeline-scrubber');
        if (scrubber) scrubber.value = String(Math.round(p * 100));
      }
    });
    mapView = new TacticalMapView(document.getElementById('map-canvas'), {
      onSelectDetection: (det) => selectDetection(det.id)
    });
    bindEvents();
    loadScenario('flood_chennai');
  });
})(window);
