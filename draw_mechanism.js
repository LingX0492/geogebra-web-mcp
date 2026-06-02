/**
 * Mechanism Diagram v3 — T-Slider with Parallel Rays
 *
 * 底座杆: A(左固定) B(中固定) 右侧T型活动滑块
 * 射线: 从A/B/C引出，三条平行 (方向角 α)
 * DE直线: 与射线夹角120° (方向角 β=α-120°)
 * CF线段: 过C平行DE，F在BH上
 *
 * Usage: node draw_mechanism.js [output_dir]
 */

const { GeoGebraController } = require('./ggb-controller.js');
const path = require('path');

const OUT_DIR = process.argv[2] || 'C:/Users/QZH04/Desktop/geogebra_mechanism';

async function main() {
  const ggb = new GeoGebraController();

  console.log('Connecting...');
  const status = await ggb.connect();
  if (!status.connected) { console.error('Failed:', status.error); process.exit(1); }
  console.log('Connected:', status.title);

  await ggb.setPerspective('AG');

  // ── Geometry ──
  const cmds = [
    // Fixed points
    `A = (0, 0)`,
    `B = (3, 0)`,

    // Sliders
    `sx = 5.5`,
    `α = 60°`,

    // T-slider: C below base rod
    `C = (sx, -2)`,

    // ── Visual: base rod ──
    `rodBase = Segment((-0.4, 0), (sx + 1.5, 0))`,

    // ── Visual: T-slider ──
    `sTop = Segment((sx - 0.7, 0.18), (sx + 0.7, 0.18))`,
    `sBot = Segment((sx - 0.7, -0.18), (sx + 0.7, -0.18))`,
    `sVert = Segment((sx, -0.18), C)`,

    // ── Visual: triangular fixed supports at A and B ──
    `supA = Polygon((-0.45, -0.6), (0.45, -0.6), A)`,
    `supB = Polygon((${3 - 0.45}, -0.6), (${3 + 0.45}, -0.6), B)`,

    // Hatch lines inside supA
    `hA1 = Segment((-0.25, -0.55), (0.05, -0.15))`,
    `hA2 = Segment((-0.08, -0.55), (0.22, -0.15))`,
    `hA3 = Segment((0.1, -0.55), (0.38, -0.1))`,
    // Hatch lines inside supB
    `hB1 = Segment((${3 - 0.25}, -0.55), (${3 + 0.05}, -0.15))`,
    `hB2 = Segment((${3 - 0.08}, -0.55), (${3 + 0.22}, -0.15))`,
    `hB3 = Segment((${3 + 0.1}, -0.55), (${3 + 0.38}, -0.1))`,

    // Ground lines under supports
    `gA = Segment((-0.6, -0.6), (0.6, -0.6))`,
    `gB = Segment((${3 - 0.6}, -0.6), (${3 + 0.6}, -0.6))`,

    // ── Direction vectors ──
    `vRay = (cos(α), sin(α))`,
    `β = α - 120°`,
    `vDE = (cos(β), sin(β))`,

    // ── Three parallel rays ──
    `rayA = Ray(A, A + vRay)`,
    `rayB = Ray(B, B + vRay)`,
    `rayC = Ray(C, C + vRay)`,

    // ── DE line: through G (on rayA), intersects rays ──
    `tG = 7`,
    `G = A + tG * vRay`,
    `lineDE = Line(G, G + vDE)`,

    // DE segment (tighter bounds)
    `D = G - 3 * vDE`,
    `E = G + 4.5 * vDE`,
    `segDE = Segment(D, E)`,

    // Intersection points
    `H = Intersect(rayB, lineDE)`,
    `I = Intersect(rayC, lineDE)`,

    // ── CF parallel to DE, F on BH ──
    `lineCF = Line(C, C + vDE)`,
    `segBH = Segment(B, H)`,
    `F = Intersect(lineCF, segBH)`,
    `segCF = Segment(C, F)`,

    // BH extension (dashed)
    `BHx = Segment(B - 0.8 * (H - B), H + 1.5 * (H - B))`,

    // ── Angle marking: 120° between ray and DE ──
    // Use 3-point angle giving 120° obtuse angle
    `PtA = G + vRay`,
    `PtD = G + vDE`,
    `angG = Angle(PtA, G, PtD)`,

    // Helper: midpoint for text label
    `angMid = G + 1.0 * (cos(α - 60°), sin(α - 60°))`,
  ];

  for (const cmd of cmds) {
    try {
      await ggb.exec(cmd);
      console.log(`  OK: ${cmd.substring(0, 50)}${cmd.length > 50 ? '...' : ''}`);
    } catch (e) {
      console.log(`  FAIL: ${cmd.substring(0, 50)} => ${e.message}`);
    }
  }

  // ── Styling ──
  console.log('\nStyling...');

  const setStyle = async (label, color, thickness) => {
    try {
      if (color) await ggb.setColor(label, color[0], color[1], color[2]);
      if (thickness) await ggb.setLineThickness(label, thickness);
    } catch (e) {}
  };

  // Base rod & T-slider — dark
  await setStyle('rodBase', [0.12, 0.12, 0.12], 6);
  await setStyle('sTop', [0.12, 0.12, 0.12], 4);
  await setStyle('sBot', [0.12, 0.12, 0.12], 4);
  await setStyle('sVert', [0.15, 0.15, 0.15], 4);

  // Supports — dark gray
  await setStyle('supA', [0.25, 0.25, 0.25], 0);
  await setStyle('supB', [0.25, 0.25, 0.25], 0);
  // Hatch lines
  for (const h of ['hA1', 'hA2', 'hA3', 'hB1', 'hB2', 'hB3']) {
    await setStyle(h, [0.35, 0.35, 0.35], 1);
  }
  // Ground lines
  await setStyle('gA', [0.2, 0.2, 0.2], 2);
  await setStyle('gB', [0.2, 0.2, 0.2], 2);

  // Rays — orange
  for (const r of ['rayA', 'rayB', 'rayC']) {
    await setStyle(r, [1.0, 0.4, 0.05], 2);
  }

  // DE — red
  await setStyle('segDE', [0.85, 0.1, 0.15], 3);

  // CF — green
  await setStyle('segCF', [0.05, 0.6, 0.3], 3);

  // BH — dark purple
  await setStyle('segBH', [0.45, 0.25, 0.7], 2);

  // BH extension — light gray dashed
  await setStyle('BHx', [0.55, 0.55, 0.55], 1);
  try { await ggb.exec('SetLineStyle("BHx", 1)'); } catch (e) {}

  // DE underlying line — dashed
  try { await ggb.exec('SetLineStyle("lineDE", 1)'); } catch (e) {}

  // ── Point styling ──
  const pointStyles = [
    ['A', 5, [0, 0, 0]], ['B', 5, [0, 0, 0]], ['C', 5, [0, 0, 0]],
    ['G', 4, [1.0, 0.4, 0.05]], ['H', 4, [1.0, 0.4, 0.05]], ['I', 4, [1.0, 0.4, 0.05]],
    ['D', 3, [0.85, 0.1, 0.15]], ['E', 3, [0.85, 0.1, 0.15]],
    ['F', 4, [0.05, 0.6, 0.3]],
  ];
  for (const [label, size, color] of pointStyles) {
    try {
      await ggb.setPointSize(label, size);
      await ggb.setColor(label, color[0], color[1], color[2]);
      await ggb.setLabelVisible(label, true);
    } catch (e) {}
  }

  // ── Angle marker styling ──
  try { await ggb.setColor('angG', 0.2, 0.5, 0.9); } catch (e) {}
  try { await ggb.setLineThickness('angG', 1.5); } catch (e) {}
  // Hide helper points for angle
  try { await ggb.setVisible('PtA', false); } catch (e) {}
  try { await ggb.setVisible('PtD', false); } catch (e) {}
  try { await ggb.setVisible('angMid', false); } catch (e) {}

  // ── Hide helpers ──
  for (const h of ['vRay', 'vDE', 'lineCF', 'β']) {
    try { await ggb.setVisible(h, false); } catch (e) {}
  }

  // ── Show sliders with captions ──
  for (const s of ['sx', 'α', 'tG']) {
    try { await ggb.setVisible(s, true); await ggb.setLabelVisible(s, true); } catch (e) {}
  }

  // ── Verify ──
  const names = await ggb.getObjectNames();
  console.log(`\nObjects: ${names.length}`);
  const key = ['A','B','C','G','H','I','F','D','E','rayA','rayB','rayC','segDE','segCF','segBH','supA','supB','sVert','sTop','sBot','angG'];
  const missing = key.filter(n => !names.includes(n));
  if (missing.length) console.log('MISSING:', missing.join(', '));
  else console.log('All key objects verified.');

  // ── Confirm angle: |α - β| ──
  console.log(`\nGeometry: α=${60}°, β=${60-120}° => angle between rays & DE = |α-β| = 120°`);

  // ── Export ──
  const fs = require('fs');
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const ggbPath = path.join(OUT_DIR, 'mechanism_diagram.ggb');
  const sv = await ggb.save(ggbPath);
  console.log(`GGB: ${sv.saved} (${sv.size} B)`);

  const pngPath = path.join(OUT_DIR, 'mechanism_diagram.png');
  const png = await ggb.exportPng(pngPath, 2);
  console.log(`PNG: ${png.saved}`);

  console.log(`\nDone. Files in ${OUT_DIR}/`);

  await new Promise(r => setTimeout(r, 2000));
  await ggb.shutdown();
}

main().catch(err => { console.error('Fatal:', err); process.exit(1); });
