/**
 * Agentic AI Decision-Support Pipeline (5 Specialized Coordinating Agents).
 *
 * NOTE: In this client-side prototype, all agent reasoning is deterministic and
 * rule-based using the provided detections, telemetry, road graph, and facilities.
 * Results are explicitly flagged as simulated/prototype outputs rather than live
 * neural-network inference.
 */
(function (global) {
  'use strict';

  const Geo = global.DisasterApp && global.DisasterApp.Georeferencing;
  const Routing = global.DisasterApp && global.DisasterApp.Routing;

  const SEVERITY_WEIGHTS = {
    critical: 38,
    severe: 27,
    moderate: 16,
    low: 7
  };

  const CLASS_LIFE_SAFETY_BONUS = {
    Person: 26,
    Vehicle: 14,
    Building: 16,
    'Flooded Area': 12,
    'Road Blockage': 15
  };

  /**
   * Computes explainable urgency score (0-100) and breakdown for a cluster/zone.
   * @param {object} zone
   * @param {Array} detections
   * @param {object} routeResult
   * @returns {{score: number, level: 'Critical'|'High'|'Moderate'|'Low', factors: Array<{label: string, points: number, detail: string}>}}
   */
  // Explainable priority score used by the response-prioritisation agent.
  function scoreZoneUrgency(zone, detections, routeResult) {
    const factors = [];

    // Aggregate person count and peak severity in one pass to avoid temporary arrays.
    let peopleCount = 0;
    let maxSev = -Infinity;
    for (const detection of detections) {
      if (detection.objectClass === 'Person') peopleCount += 1;
      const severityScore = SEVERITY_WEIGHTS[detection.severity] || 10;
      if (severityScore > maxSev) maxSev = severityScore;
    }

    const lifePoints = Math.min(35, peopleCount * 15);
    if (lifePoints > 0) {
      factors.push({
        label: 'Life Safety Risk',
        points: lifePoints,
        detail: `${peopleCount} person detection(s) in hazard area`
      });
    }

    // Preserve the zone-level fallback when there are no detections.
    if (detections.length === 0) {
      maxSev = SEVERITY_WEIGHTS[zone.baseSeverity] || 15;
    }
    const damagePoints = Math.min(30, Math.round(maxSev * 0.78));
    factors.push({
      label: 'Structural / Hazard Severity',
      points: damagePoints,
      detail: `Peak severity "${zone.baseSeverity}" across ${detections.length} detection(s)`
    });

    const pop = Number(zone.estimatedPopulation) || 0;
    const popPoints = Math.min(20, Math.round(pop / 25));
    factors.push({
      label: 'Population Exposure',
      points: popPoints,
      detail: `~${pop} residents in local catchment`
    });

    let accessPoints = 5;
    let accessDetail = 'Direct clear road access available';
    if (!routeResult || !routeResult.reachable) {
      accessPoints = 15;
      accessDetail = 'All road links blocked/flooded — aerial or boat dispatch needed';
    } else if (routeResult.route && routeResult.route.hasCautionSegment) {
      accessPoints = 10;
      accessDetail = `Accessible via caution detour (${routeResult.totalDistanceM} m)`;
    } else if (routeResult.route && routeResult.route.blockedBypassCount > 0) {
      accessPoints = 8;
      accessDetail = `Detouring around ${routeResult.route.blockedBypassCount} blocked road(s) (${routeResult.totalDistanceM} m)`;
    }
    factors.push({
      label: 'Accessibility & Isolation',
      points: accessPoints,
      detail: accessDetail
    });

    const rawTotal = factors.reduce((sum, f) => sum + f.points, 0);
    const score = Math.max(0, Math.min(100, rawTotal));
    let level = 'Low';
    if (score >= 75) level = 'Critical';
    else if (score >= 55) level = 'High';
    else if (score >= 35) level = 'Moderate';

    return { score, level, factors };
  }

  /**
   * Allocates available emergency resources across priority-ranked zones.
   * @param {Array} rankedZones
   * @param {{rescueTeams: number, boats: number, ambulances: number, clearingCrews: number}} availableResources
   * @returns {Array}
   */
  function allocateResources(rankedZones, availableResources) {
    const pool = {
      rescueTeams: Math.max(0, Number(availableResources.rescueTeams) || 0),
      boats: Math.max(0, Number(availableResources.boats) || 0),
      ambulances: Math.max(0, Number(availableResources.ambulances) || 0),
      clearingCrews: Math.max(0, Number(availableResources.clearingCrews) || 0)
    };

    return rankedZones.map((item, idx) => {
      const assigned = [];
      const warnings = [];

      const needsBoat = item.hazardType === 'flood' || !item.routeInfo.reachable;
      const hasPeople = item.detections.some((d) => d.objectClass === 'Person');
      const hasRoadBlock =
        item.detections.some((d) => d.objectClass === 'Road Blockage') ||
        (item.routeInfo.route && item.routeInfo.route.blockedBypassCount > 0);

      if (pool.rescueTeams > 0) {
        pool.rescueTeams -= 1;
        assigned.push('1x Rescue / NDRF Team');
      } else {
        warnings.push('No spare Rescue Team left in pool — queue next available unit');
      }

      if (needsBoat) {
        if (pool.boats > 0) {
          pool.boats -= 1;
          assigned.push('1x Inflatable Boat / Airlift Kit');
        } else {
          warnings.push('Boat pool exhausted — request mutual-aid watercraft');
        }
      }

      if (hasPeople || item.urgency.score >= 60) {
        if (pool.ambulances > 0) {
          pool.ambulances -= 1;
          assigned.push('1x Ambulance / Medical Triage');
        } else {
          warnings.push('Ambulance pool exhausted — stage patients at nearest shelter');
        }
      }

      if (hasRoadBlock && pool.clearingCrews > 0) {
        pool.clearingCrews -= 1;
        assigned.push('1x Road-Clearing Crew');
      }

      return {
        ...item,
        rank: idx + 1,
        assignedUnits: assigned,
        resourceWarnings: warnings
      };
    });
  }

  /**
   * Executes the 5-agent disaster assessment and response pipeline.
   * @param {object} context
   * @returns {object}
   */
  function runAgentPipeline(context) {
    const {
      scenarioName,
      mediaLabel,
      isSimulatedMedia = true,
      telemetry,
      detections = [],
      zones = [],
      roadNetwork = { nodes: [], edges: [] },
      facilities = [],
      groundTruthPoints = [],
      availableResources = { rescueTeams: 3, boats: 2, ambulances: 2, clearingCrews: 2 }
    } = context;

    const agentTrace = [];

    // Agent 1: Vision & Multimodal Intake Agent
    const classCounts = detections.reduce((acc, d) => {
      acc[d.objectClass] = (acc[d.objectClass] || 0) + 1;
      return acc;
    }, {});
    const isCustomNoDetector = !isSimulatedMedia && detections.length === 0;
    agentTrace.push({
      id: 'vision-intake',
      name: '1. Vision & Multimodal Intake Agent',
      status: 'completed',
      mode: isSimulatedMedia ? 'Simulated Sample Detections' : 'Live Detection Not Implemented',
      summary: isCustomNoDetector
        ? `Validated uploaded media "${mediaLabel || scenarioName}". Live object detection is not implemented in this browser prototype; no fabricated bounding boxes were generated.`
        : `Processed "${mediaLabel || scenarioName}" with ${detections.length} candidate object detections across ${Object.keys(classCounts).length} classes.`,
      details: isCustomNoDetector
        ? [
            'Upload passed client-side type, size, and magic-byte validation',
            'Select a built-in demo scenario to inspect simulated object detections'
          ]
        : Object.entries(classCounts).map(([k, v]) => `${k}: ${v}`)
    });

    // Agent 2: Georeferencing & Error Evaluation Agent
    const georeferencedDetections = detections.map((det) => {
      const cx = det.bbox.x + det.bbox.w / 2;
      const cy = det.bbox.y + det.bbox.h; // bottom-center touches ground plane
      const projected = Geo.projectPixelToGround(cx, cy, telemetry);
      return {
        ...det,
        lat: projected.lat,
        lon: projected.lon,
        eastOffsetM: projected.eastOffsetM,
        northOffsetM: projected.northOffsetM,
        georefMode: isSimulatedMedia ? 'Simulated GNSS + Pinhole Projection' : 'User Telemetry Projection (Unverified)'
      };
    });

    const evalPairs = groundTruthPoints
      .map((gt) => {
        const match = georeferencedDetections.find((d) => d.id === gt.detectionId);
        if (!match) return null;
        return {
          id: gt.detectionId,
          label: gt.label,
          estimatedLat: match.lat,
          estimatedLon: match.lon,
          actualLat: gt.actualLat,
          actualLon: gt.actualLon
        };
      })
      .filter(Boolean);

    const accuracyReport = Geo.evaluateGeoreferencingAccuracy(evalPairs, Geo.TARGET_MPE_METRES);

    agentTrace.push({
      id: 'georef-agent',
      name: '2. Georeferencing & Error Evaluation Agent',
      status: 'completed',
      mode: evalPairs.length > 0 ? 'Simulated Checkpoints Evaluated' : 'No Ground-Truth Checkpoints',
      summary:
        evalPairs.length > 0
          ? `Georeferenced ${georeferencedDetections.length} objects. Simulated Mean Positional Error: ${accuracyReport.meanErrorM} m (target <= ${accuracyReport.targetMetres} m: ${accuracyReport.withinTarget ? 'PASS' : 'NEEDS CALIBRATION'}).`
          : isCustomNoDetector
            ? 'No image detections to georeference on custom upload (live object detection not implemented). UAV ground footprint is still projected from entered telemetry.'
            : `Projected ${georeferencedDetections.length} bounding boxes using entered UAV GNSS & camera intrinsics (no ground-truth checkpoints provided to verify accuracy).`,
      details: accuracyReport.perPoint.map((p) => `${p.label}: ${p.errorM} m offset`)
    });

    // Agent 3: Damage & Vulnerability Analysis Agent
    const severeCount = georeferencedDetections.filter(
      (d) => d.severity === 'critical' || d.severity === 'severe'
    ).length;
    const totalAffectedPop = zones.reduce((s, z) => s + (Number(z.estimatedPopulation) || 0), 0);
    agentTrace.push({
      id: 'damage-agent',
      name: '3. Damage & Vulnerability Analysis Agent',
      status: 'completed',
      mode: 'Deterministic Severity Scoring',
      summary: `Identified ${severeCount} critical/severe detections across ${zones.length} operational zones (~${totalAffectedPop} estimated exposed residents).`,
      details: zones.map((z) => `${z.name}: ${z.baseSeverity.toUpperCase()} (${z.hazardType})`)
    });

    // Agent 4: Spatial Reasoning & Access Agent
    const zoneAssessments = zones.map((zone) => {
      const zoneDetections = georeferencedDetections.filter((d) => d.zoneId === zone.id);
      const routeInfo = Routing.findBestFacilityRoute(roadNetwork, facilities, zone.lat, zone.lon);
      const urgency = scoreZoneUrgency(zone, zoneDetections, routeInfo);
      return {
        ...zone,
        detections: zoneDetections,
        routeInfo,
        urgency
      };
    });

    const reachableZones = zoneAssessments.filter((z) => z.routeInfo && z.routeInfo.reachable).length;
    agentTrace.push({
      id: 'spatial-agent',
      name: '4. Spatial Reasoning & Access Agent',
      status: 'completed',
      mode: 'Dijkstra Accessible-Road Graph',
      summary: `Evaluated road passability to ${facilities.length} critical facilities: ${reachableZones}/${zoneAssessments.length} zones have an accessible road route.`,
      details: zoneAssessments.map((z) =>
        z.routeInfo && z.routeInfo.reachable
          ? `${z.name}: ${z.routeInfo.facility.name} (${z.routeInfo.totalDistanceM} m, ~${z.routeInfo.etaMinutes} min)`
          : `${z.name}: Road cut off — boat/air dispatch required`
      )
    });

    // Agent 5: Response & Resource Prioritisation Agent
    const sorted = [...zoneAssessments].sort((a, b) => b.urgency.score - a.urgency.score);
    const recommendations = allocateResources(sorted, availableResources);

    agentTrace.push({
      id: 'response-agent',
      name: '5. Response & Resource Prioritisation Agent',
      status: 'completed',
      mode: 'Explainable Rule-Based Allocation',
      summary: `Ranked ${recommendations.length} priority zones. Top priority: "${recommendations[0] ? recommendations[0].name : 'N/A'}" (Score ${recommendations[0] ? recommendations[0].urgency.score : 0}/100).`,
      details: recommendations.map(
        (r) => `#${r.rank} ${r.name} (${r.urgency.score}/100) -> ${r.assignedUnits.join(', ') || 'Pending unit availability'}`
      )
    });

    return {
      generatedAt: new Date().toISOString(),
      isSimulated: true,
      georeferencedDetections,
      accuracyReport,
      recommendations,
      agentTrace
    };
  }

  const api = {
    SEVERITY_WEIGHTS,
    CLASS_LIFE_SAFETY_BONUS,
    scoreZoneUrgency,
    allocateResources,
    runAgentPipeline
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  global.DisasterApp = global.DisasterApp || {};
  global.DisasterApp.Agents = api;
})(typeof window !== 'undefined' ? window : globalThis);
