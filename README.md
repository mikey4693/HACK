# AEGIS-AI: Chennai Urban Flood Assessment & Agentic Response Prototype

Built for **PromptWars × TechSpark** (*Agentic AI-Powered Disaster Assessment and Emergency Response System*), focused on a **simulated Chennai urban flood response demo area** (Adyar Riverbank & Kotturpuram Corridor, ~13.0108° N, 80.2362° E).

## Honest Scope & Simulation Notice
This browser prototype implements a complete end-to-end decision-support workflow with **zero external runtime dependencies** and **zero client-side secrets**:
- **Simulated / Placeholder Vision & Location Scenarios:** Sample Chennai locations (Adyar Riverbank, Kotturpuram Canal Underpass, Sardar Patel Feeder Road, relief camps, and NDRF hubs), object detections (`Person`, `Vehicle`, `Building`, `Flooded Area`, `Road Blockage`), pre/post baseline views, SAR overlays, and response recommendations are **clearly labelled simulated demo data**—not verified real-world disaster feeds or live neural-network inference.
- **Live Mathematical & Algorithmic Logic:** Pinhole + orientation ground georeferencing, Haversine Mean Positional Error (MPE) evaluation against the **10 m target**, Dijkstra accessible-road routing avoiding flooded/blocked edges, deterministic 5-agent urgency scoring, and RFC-4180 CSV / RFC-7946 GeoJSON exports execute genuinely in code.
- **Unverified Custom Uploads:** When you upload your own image or video, preview boxes are explicitly marked as simulated placeholders and coordinates are marked unverified unless external ground-truth telemetry is supplied.

## Problem-to-Response Alignment
For the Chennai urban-flood use case, the prototype demonstrates a single response workflow:
- **Assess:** accept UAV-style imagery or a user upload, validate the file, and present detections (simulated for demo scenarios and custom uploads).
- **Locate:** convert image coordinates to map coordinates when telemetry/calibration is available; otherwise mark custom-upload locations unverified.
- **Prioritize:** combine hazard severity, people detected, population exposure, and route accessibility into an explainable zone urgency score.
- **Respond:** find passable routes and show resource-allocation recommendations for review by a human responder.
- **Report:** export assessment records as CSV or GeoJSON for downstream use.

This is decision support for a demonstration, not a live emergency dispatch system. Responders must verify locations, detections, and recommendations before operational use.

## Features Mapped to the Problem Statement
1. **Multimodal Data Intake & Security Validation (`js/validation.js`):**
   - Built-in Flood, Cyclone, and Earthquake demo scenarios plus image/video upload (`PNG`, `JPG`, `WebP`, `MP4`, `WebM`, `MOV`, max 50 MB).
   - Validates extension, MIME type, binary magic-byte header, and sanitized filenames.
2. **Annotated UAV / Satellite Viewer (`js/mediaViewer.js`):**
   - Switches between Post-Event, Pre-Event Baseline, and Simulated SAR layers; supports UAV sweep playback, frame scrubbing, interactive bounding-box selection, and PNG snapshot export.
3. **UAV Georeferencing & 10 m MPE Evaluator (`js/georeferencing.js`):**
   - Projects bounding-box pixels onto WGS84 ground coordinates using UAV GNSS, pitch/yaw/roll, and camera intrinsics, then compares against ground-truth checkpoints against the `<= 10 m` target.
4. **Spatial Reasoning & Tactical Map (`js/routing.js`, `js/mapView.js`):**
   - Visualizes UAV footprint, clear/caution/blocked roads, hospitals/shelters/NDRF hubs, and computes shortest passable routes with Dijkstra's algorithm.
5. **5-Agent Coordination & Explainable Recommendations (`js/agents.js`):**
   - Runs Vision Intake, Georeferencing, Damage Analysis, Spatial Reasoning, and Response Prioritisation agents with interactive resource pool allocation.
6. **CSV & GeoJSON Export (`js/exporters.js`):**
   - Neutralizes spreadsheet formula injection (`=`, `+`, `-`, `@`) in CSV and outputs valid `FeatureCollection` GeoJSON (`[lon, lat]`).

## How to Run
Because the project uses standard HTML, CSS, and classic deferred JavaScript with zero build tools or CDN dependencies:
1. **Quickest way:** Double-click `index.html` in Windows File Explorer to open it directly in Edge or Chrome.
2. **Or via any local static server** (if you have Python/Node/VS Code Live Server) or **GitHub Pages**.

## How to Run Automated Tests
1. Double-click `tests.html` in Windows File Explorer (or open `tests.html` in your browser, or click **Run Automated Tests** in the app header).
2. All unit tests in `tests/core.test.js` run automatically on page load and display pass/fail details for validation, georeferencing math, MPE evaluation, blocked-road routing, agent prioritization, and CSV/GeoJSON export security.

## Evaluator Walkthrough & Verification
1. Open `index.html` (or the deployed demo), choose the Chennai flood scenario, and run the 5-agent pipeline.
2. Select a detection to inspect its linked map/media context; change resource counts and rerun to compare recommendations.
3. Export the assessment as CSV and GeoJSON. These outputs are generated by the browser-side code.
4. Open `tests.html` and use **Re-Run All Tests** to run the included regression checks.

The test suite covers representative validation, georeferencing, routing, agent scoring, and export cases. Passing these checks is not a substitute for field validation or operational safety review.

