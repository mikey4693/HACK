/**
 * Spatial Reasoning & Accessible Road Network Routing (Dijkstra).
 * Finds shortest passable paths from critical facilities / response bases
 * to affected disaster zones while avoiding flooded or blocked roads.
 */
(function (global) {
  'use strict';

  const Geo = global.DisasterApp && global.DisasterApp.Georeferencing;

  function edgeDistance(nodeA, nodeB) {
    if (Geo && typeof Geo.haversineDistanceMetres === 'function') {
      return Geo.haversineDistanceMetres(nodeA.lat, nodeA.lon, nodeB.lat, nodeB.lon);
    }
    const dLat = (nodeB.lat - nodeA.lat) * 111320;
    const dLon = (nodeB.lon - nodeA.lon) * 111320 * Math.cos((nodeA.lat * Math.PI) / 180);
    return Math.hypot(dLat, dLon);
  }

  /**
   * Finds the nearest road node in the network to a given (lat, lon) coordinate.
   * @param {Array<{id: string, lat: number, lon: number}>} nodes
   * @param {number} lat
   * @param {number} lon
   * @returns {{node: object|null, distanceM: number}}
   */
  function findNearestNode(nodes, lat, lon) {
    if (!Array.isArray(nodes) || nodes.length === 0) {
      return { node: null, distanceM: Infinity };
    }
    let best = null;
    let bestDist = Infinity;
    for (const node of nodes) {
      const d = edgeDistance({ lat, lon }, node);
      if (d < bestDist) {
        bestDist = d;
        best = node;
      }
    }
    return { node: best, distanceM: Number(bestDist.toFixed(1)) };
  }

  /**
   * Computes shortest accessible path using Dijkstra's algorithm, ignoring edges
   * whose status is 'blocked' or 'flooded' unless allowCaution is false on 'caution'.
   * @param {{nodes: Array, edges: Array}} roadNetwork
   * @param {string} startNodeId
   * @param {string} targetNodeId
   * @returns {{reachable: boolean, nodeIds: string[], coordinates: Array<{lat: number, lon: number}>, distanceM: number, blockedBypassCount: number, hasCautionSegment: boolean}}
   */
  function findShortestAccessibleRoute(roadNetwork, startNodeId, targetNodeId) {
    const empty = {
      reachable: false,
      nodeIds: [],
      coordinates: [],
      distanceM: Infinity,
      blockedBypassCount: 0,
      hasCautionSegment: false
    };

    if (!roadNetwork || !Array.isArray(roadNetwork.nodes) || !Array.isArray(roadNetwork.edges)) {
      return empty;
    }

    const nodeMap = new Map();
    for (const n of roadNetwork.nodes) {
      nodeMap.set(n.id, n);
    }
    if (!nodeMap.has(startNodeId) || !nodeMap.has(targetNodeId)) {
      return empty;
    }

    const adj = new Map();
    for (const n of roadNetwork.nodes) {
      adj.set(n.id, []);
    }

    let blockedCount = 0;
    for (const edge of roadNetwork.edges) {
      if (edge.status === 'blocked' || edge.status === 'flooded') {
        blockedCount += 1;
        continue;
      }
      const a = nodeMap.get(edge.from);
      const b = nodeMap.get(edge.to);
      if (!a || !b) continue;
      const baseDist = edge.distanceM || edgeDistance(a, b);
      // Slight routing penalty on 'caution' roads so clear roads are preferred when available
      const weight = edge.status === 'caution' ? baseDist * 1.25 : baseDist;
      adj.get(edge.from).push({ to: edge.to, weight, dist: baseDist, status: edge.status || 'clear' });
      adj.get(edge.to).push({ to: edge.from, weight, dist: baseDist, status: edge.status || 'clear' });
    }

    const dist = new Map();
    const realDist = new Map();
    const prev = new Map();
    const edgeUsedStatus = new Map();
    const unvisited = new Set();

    for (const n of roadNetwork.nodes) {
      dist.set(n.id, Infinity);
      realDist.set(n.id, Infinity);
      unvisited.add(n.id);
    }
    dist.set(startNodeId, 0);
    realDist.set(startNodeId, 0);

    while (unvisited.size > 0) {
      let current = null;
      let smallest = Infinity;
      for (const id of unvisited) {
        const d = dist.get(id);
        if (d < smallest) {
          smallest = d;
          current = id;
        }
      }
      if (current === null || smallest === Infinity) break;
      if (current === targetNodeId) break;
      unvisited.delete(current);

      const neighbors = adj.get(current) || [];
      for (const nb of neighbors) {
        if (!unvisited.has(nb.to)) continue;
        const alt = dist.get(current) + nb.weight;
        if (alt < dist.get(nb.to)) {
          dist.set(nb.to, alt);
          realDist.set(nb.to, realDist.get(current) + nb.dist);
          prev.set(nb.to, current);
          edgeUsedStatus.set(nb.to, nb.status);
        }
      }
    }

    if (!Number.isFinite(realDist.get(targetNodeId))) {
      return { ...empty, blockedBypassCount: blockedCount };
    }

    const nodeIds = [];
    let hasCautionSegment = false;
    let curr = targetNodeId;
    while (curr !== undefined) {
      nodeIds.unshift(curr);
      if (edgeUsedStatus.get(curr) === 'caution') {
        hasCautionSegment = true;
      }
      if (curr === startNodeId) break;
      curr = prev.get(curr);
    }

    const coordinates = nodeIds.map((id) => {
      const n = nodeMap.get(id);
      return { lat: n.lat, lon: n.lon, id: n.id, label: n.label || n.id };
    });

    return {
      reachable: true,
      nodeIds,
      coordinates,
      distanceM: Number(realDist.get(targetNodeId).toFixed(1)),
      blockedBypassCount: blockedCount,
      hasCautionSegment
    };
  }

  /**
   * Finds the best reachable staging facility for a target coordinate.
   * @param {{nodes: Array, edges: Array}} roadNetwork
   * @param {Array} facilities
   * @param {number} targetLat
   * @param {number} targetLon
   * @returns {object}
   */
  function findBestFacilityRoute(roadNetwork, facilities, targetLat, targetLon) {
    const targetSnap = findNearestNode(roadNetwork.nodes, targetLat, targetLon);
    if (!targetSnap.node || !Array.isArray(facilities) || facilities.length === 0) {
      return { reachable: false, facility: null, route: null };
    }

    let best = null;
    for (const facility of facilities) {
      const facSnap = findNearestNode(roadNetwork.nodes, facility.lat, facility.lon);
      if (!facSnap.node) continue;
      const route = findShortestAccessibleRoute(roadNetwork, facSnap.node.id, targetSnap.node.id);
      if (route.reachable) {
        const totalDist = route.distanceM + facSnap.distanceM + targetSnap.distanceM;
        if (!best || totalDist < best.totalDistanceM) {
          best = {
            reachable: true,
            facility,
            route,
            totalDistanceM: Number(totalDist.toFixed(1)),
            etaMinutes: Math.max(2, Math.round(totalDist / 450)) // ~27 km/h disaster convoy average
          };
        }
      }
    }

    return best || { reachable: false, facility: facilities[0], route: null, totalDistanceM: Infinity, etaMinutes: null };
  }

  const api = {
    findNearestNode,
    findShortestAccessibleRoute,
    findBestFacilityRoute
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  global.DisasterApp = global.DisasterApp || {};
  global.DisasterApp.Routing = api;
})(typeof window !== 'undefined' ? window : globalThis);
