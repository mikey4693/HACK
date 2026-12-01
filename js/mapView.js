/**
 * Interactive Tactical Geospatial Map View (Canvas-based, zero external tile dependency).
 * Renders UAV footprint, road network accessibility (clear/caution/blocked/flooded),
 * accessible Dijkstra response routes, critical facilities, and georeferenced detections.
 */
(function (global) {
  'use strict';

  const Geo = global.DisasterApp && global.DisasterApp.Georeferencing;

  class TacticalMapView {
    constructor(canvas, options = {}) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.onSelectDetection = options.onSelectDetection || (() => {});
      this.scenario = null;
      this.pipelineResult = null;
      this.selectedDetectionId = null;
      this.showSarOverlay = false;
      this.showRoutes = true;
      this.zoom = 1;
      this.panX = 0;
      this.panY = 0;
      this._markerPositions = [];

      this.canvas.addEventListener('click', (e) => this._handleClick(e));
    }

    setData(scenario, pipelineResult) {
      this.scenario = scenario;
      this.pipelineResult = pipelineResult;
      this.zoom = 1;
      this.panX = 0;
      this.panY = 0;
      this.render();
    }

    setSelectedDetection(id) {
      this.selectedDetectionId = id;
      this.render();
    }

    setSarOverlay(enabled) {
      this.showSarOverlay = Boolean(enabled);
      this.render();
    }

    setShowRoutes(enabled) {
      this.showRoutes = Boolean(enabled);
      this.render();
    }

    adjustZoom(factor) {
      this.zoom = Math.max(0.6, Math.min(3.5, this.zoom * factor));
      this.render();
    }

    resetView() {
      this.zoom = 1;
      this.panX = 0;
      this.panY = 0;
      this.render();
    }

    _computeBounds() {
      const points = [];
      if (this.scenario) {
        (this.scenario.roadNetwork.nodes || []).forEach((n) => points.push(n));
        (this.scenario.facilities || []).forEach((f) => points.push(f));
        (this.scenario.zones || []).forEach((z) => points.push(z));
      }
      if (this.pipelineResult) {
        (this.pipelineResult.georeferencedDetections || []).forEach((d) => points.push(d));
      }
      if (points.length === 0) {
        return { minLat: 13.0, maxLat: 13.02, minLon: 80.23, maxLon: 80.25 };
      }

      let minLat = Infinity;
      let maxLat = -Infinity;
      let minLon = Infinity;
      let maxLon = -Infinity;

      for (const p of points) {
        if (!Number.isFinite(p.lat) || !Number.isFinite(p.lon)) continue;
        minLat = Math.min(minLat, p.lat);
        maxLat = Math.max(maxLat, p.lat);
        minLon = Math.min(minLon, p.lon);
        maxLon = Math.max(maxLon, p.lon);
      }

      const padLat = Math.max(0.0005, (maxLat - minLat) * 0.18);
      const padLon = Math.max(0.0005, (maxLon - minLon) * 0.18);

      return {
        minLat: minLat - padLat,
        maxLat: maxLat + padLat,
        minLon: minLon - padLon,
        maxLon: maxLon + padLon
      };
    }

    _project(lat, lon, bounds) {
      const w = this.canvas.width;
      const h = this.canvas.height;
      const nx = (lon - bounds.minLon) / (bounds.maxLon - bounds.minLon || 1);
      const ny = 1 - (lat - bounds.minLat) / (bounds.maxLat - bounds.minLat || 1);
      const cx = w / 2;
      const cy = h / 2;
      return {
        x: cx + (nx * w - cx) * this.zoom + this.panX,
        y: cy + (ny * h - cy) * this.zoom + this.panY
      };
    }

    render() {
      const { canvas, ctx } = this;
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      // Background
      ctx.fillStyle = this.showSarOverlay ? '#07131e' : '#0f172a';
      ctx.fillRect(0, 0, w, h);

      const bounds = this._computeBounds();
      this._drawCoordGrid(bounds);

      if (!this.scenario) return;

      // UAV Camera Footprint polygon
      if (Geo && this.scenario.telemetry) {
        const footprint = Geo.computeImageFootprint(this.scenario.telemetry);
        ctx.save();
        ctx.fillStyle = 'rgba(56, 189, 248, 0.08)';
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
        ctx.setLineDash([6, 4]);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        footprint.forEach((pt, idx) => {
          const p = this._project(pt.lat, pt.lon, bounds);
          if (idx === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Affected Zones (hazard circles)
      for (const zone of this.scenario.zones || []) {
        const zp = this._project(zone.lat, zone.lon, bounds);
        const radius = (zone.baseSeverity === 'critical' ? 42 : 32) * Math.min(1.5, this.zoom);
        ctx.save();
        ctx.fillStyle =
          this.showSarOverlay && zone.hazardType === 'flood'
            ? 'rgba(6, 182, 212, 0.28)'
            : zone.baseSeverity === 'critical'
              ? 'rgba(239, 68, 68, 0.18)'
              : 'rgba(249, 115, 22, 0.16)';
        ctx.strokeStyle = zone.baseSeverity === 'critical' ? '#ef4444' : '#f97316';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(zp.x, zp.y, radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#e2e8f0';
        ctx.font = '600 11px system-ui, sans-serif';
        ctx.fillText(zone.name, zp.x - radius * 0.7, zp.y - radius - 5);
        ctx.restore();
      }

      // Road Network Edges
      const nodeMap = new Map();
      (this.scenario.roadNetwork.nodes || []).forEach((n) => nodeMap.set(n.id, n));
      for (const edge of this.scenario.roadNetwork.edges || []) {
        const a = nodeMap.get(edge.from);
        const b = nodeMap.get(edge.to);
        if (!a || !b) continue;
        const pa = this._project(a.lat, a.lon, bounds);
        const pb = this._project(b.lat, b.lon, bounds);

        ctx.save();
        ctx.lineWidth = edge.status === 'clear' ? 4 : 4.5;
        if (edge.status === 'blocked' || edge.status === 'flooded') {
          ctx.strokeStyle = '#ef4444';
          ctx.setLineDash([6, 5]);
        } else if (edge.status === 'caution') {
          ctx.strokeStyle = '#facc15';
        } else {
          ctx.strokeStyle = '#475569';
        }
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        ctx.stroke();
        ctx.restore();
      }

      // Recommended Accessible Routes
      if (this.showRoutes && this.pipelineResult && Array.isArray(this.pipelineResult.recommendations)) {
        for (const rec of this.pipelineResult.recommendations) {
          if (!rec.routeInfo || !rec.routeInfo.reachable || !rec.routeInfo.route) continue;
          const coords = rec.routeInfo.route.coordinates;
          if (!coords || coords.length < 2) continue;
          ctx.save();
          ctx.strokeStyle = rec.rank === 1 ? '#22c55e' : '#38bdf8';
          ctx.lineWidth = rec.rank === 1 ? 4.5 : 3;
          ctx.beginPath();
          coords.forEach((c, idx) => {
            const p = this._project(c.lat, c.lon, bounds);
            if (idx === 0) ctx.moveTo(p.x, p.y);
            else ctx.lineTo(p.x, p.y);
          });
          ctx.stroke();
          ctx.restore();
        }
      }

      // Critical Facilities
      for (const fac of this.scenario.facilities || []) {
        const fp = this._project(fac.lat, fac.lon, bounds);
        ctx.save();
        ctx.fillStyle = fac.type === 'hospital' ? '#10b981' : fac.type === 'ndrf' ? '#3b82f6' : '#a855f7';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.fillRect(fp.x - 8, fp.y - 8, 16, 16);
        ctx.strokeRect(fp.x - 8, fp.y - 8, 16, 16);
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 10px system-ui, sans-serif';
        const badge = fac.type === 'hospital' ? 'H' : fac.type === 'ndrf' ? 'R' : 'S';
        ctx.fillText(badge, fp.x - 3.5, fp.y + 3.5);
        ctx.fillStyle = '#cbd5e1';
        ctx.font = '600 11px system-ui, sans-serif';
        ctx.fillText(fac.name, fp.x + 12, fp.y + 4);
        ctx.restore();
      }

      // Georeferenced Detection Markers
      this._markerPositions = [];
      const detections = (this.pipelineResult && this.pipelineResult.georeferencedDetections) || [];
      for (const det of detections) {
        const dp = this._project(det.lat, det.lon, bounds);
        const isSel = det.id === this.selectedDetectionId;
        this._markerPositions.push({ id: det.id, det, x: dp.x, y: dp.y });

        ctx.save();
        ctx.fillStyle =
          det.severity === 'critical'
            ? '#ef4444'
            : det.severity === 'severe'
              ? '#f97316'
              : '#eab308';
        ctx.strokeStyle = isSel ? '#ffffff' : '#0f172a';
        ctx.lineWidth = isSel ? 3 : 1.5;
        ctx.beginPath();
        ctx.arc(dp.x, dp.y, isSel ? 9 : 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        if (isSel) {
          ctx.fillStyle = '#f8fafc';
          ctx.font = '700 11px system-ui, sans-serif';
          ctx.fillText(`${det.id} (${det.objectClass})`, dp.x + 11, dp.y - 6);
        }
        ctx.restore();
      }

      this._drawNorthAndScale(bounds);
    }

    _drawCoordGrid(bounds) {
      const { canvas, ctx } = this;
      ctx.save();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
      ctx.lineWidth = 1;
      for (let i = 1; i < 4; i++) {
        const gx = (canvas.width / 4) * i;
        const gy = (canvas.height / 4) * i;
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, canvas.height);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(canvas.width, gy);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(203, 213, 225, 0.72)';
      ctx.font = '10px monospace';
      ctx.fillText(`NW ${bounds.maxLat.toFixed(4)}, ${bounds.minLon.toFixed(4)}`, 10, 16);
      ctx.fillText(`SE ${bounds.minLat.toFixed(4)}, ${bounds.maxLon.toFixed(4)}`, canvas.width - 140, canvas.height - 10);
      ctx.restore();
    }

    _drawNorthAndScale(bounds) {
      const { canvas, ctx } = this;
      ctx.save();
      // North arrow
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.fillRect(canvas.width - 42, 10, 32, 32);
      ctx.fillStyle = '#38bdf8';
      ctx.font = '700 12px system-ui, sans-serif';
      ctx.fillText('N', canvas.width - 30, 26);
      ctx.fillText('▲', canvas.width - 31, 38);

      // Approximate scale bar
      if (Geo) {
        const spanM = Geo.haversineDistanceMetres(bounds.minLat, bounds.minLon, bounds.minLat, bounds.maxLon);
        const barMeters = Math.max(25, Math.round((spanM / this.zoom) * 0.18 / 10) * 10);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.fillRect(10, canvas.height - 34, 115, 24);
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(18, canvas.height - 17);
        ctx.lineTo(98, canvas.height - 17);
        ctx.stroke();
        ctx.fillStyle = '#e2e8f0';
        ctx.font = '600 10px monospace';
        ctx.fillText(`~${barMeters} m`, 22, canvas.height - 21);
      }
      ctx.restore();
    }

    _handleClick(event) {
      const rect = this.canvas.getBoundingClientRect();
      const sx = this.canvas.width / rect.width;
      const sy = this.canvas.height / rect.height;
      const cx = (event.clientX - rect.left) * sx;
      const cy = (event.clientY - rect.top) * sy;

      let closest = null;
      let minDist = 18;
      for (const m of this._markerPositions) {
        const d = Math.hypot(cx - m.x, cy - m.y);
        if (d < minDist) {
          minDist = d;
          closest = m.det;
        }
      }
      if (closest) {
        this.selectedDetectionId = closest.id;
        this.render();
        this.onSelectDetection(closest);
      }
    }
  }

  global.DisasterApp = global.DisasterApp || {};
  global.DisasterApp.TacticalMapView = TacticalMapView;
})(typeof window !== 'undefined' ? window : globalThis);
