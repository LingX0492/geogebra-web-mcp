/**
 * Jaw Crusher (颚式破碎机) — True 6-Bar Mechanism
 *
 * 6杆机构（非对称）：
 *   Link 1: 机架 Frame
 *   Link 2: 偏心轴 Eccentric (O1A)
 *   Link 3: 连杆 Pitman (AB)        ← 功能性连杆，非装饰
 *   Link 4: 肘板 Toggle (BC)
 *   Link 5: 动颚 Swing Jaw (CDE, 三角形构件)
 *   Link 6: 拉杆弹簧 Tension Rod (Pslider 沿导轨滑动)
 *
 * 运动副: 6R + 1P = 7低副
 * DOF = 3(6-1) - 2×7 = 1
 *
 * 运动传递链: θ→A→B→C→E→Pslider (全链联动)
 *
 * AB 的必要性: 偏心轴O1A转动,通过AB(连杆)驱动B在曲柄圆上运动。
 *   无AB则O1A与O1B合为同一曲柄→退化为5杆(AB消失)
 */

const { GeoGebraController } = require('./ggb-controller.js');

// ── Parameters ──
const O1  = { x: 2.2, y: 6.8 };   // 偏心轴轴承 (靠近D保证杆长约束)
const D   = { x: 5.0, y: 6.5 };   // 动颚顶部支点
const Fg  = { x: 2.5, y: 0.8 };   // 拉杆导轨座(垂直导轨)

// 关键约束: |Lp - rCrank| ≤ rEcc ≤ Lp + rCrank (确保B存在)
//           |Lt - Lsu| ≤ |BD| ≤ Lt + Lsu        (确保C存在)
const rEcc   = 0.55;   // 偏心距 O1→A
const Lp     = 0.85;   // 连杆 A→B
const rCrank = 0.65;   // B的轨迹圆半径 O1→B
const Lt     = 2.2;    // 肘板 B→C
const Lsu    = 1.5;    // 动颚上臂 D→C
const Lsl    = 4.2;    // 动颚下臂 D→E
const L6     = 1.8;    // 拉杆长度 |Pslider→E|

async function main() {
  const ggb = new GeoGebraController();
  console.log('Connecting...');
  const st = await ggb.connect();
  if (!st.connected) { console.error(st.error); process.exit(1); }
  console.log('Connected:', st.title);
  await ggb.setPerspective('G');

  // ═══════════════════════════════════════════
  // 构建6杆机构 (按运动链顺序)
  // ═══════════════════════════════════════════
  const cmds = [
    // ── 固定点 ──
    `O1 = (${O1.x}, ${O1.y})`,
    `D = (${D.x}, ${D.y})`,
    `Fg = (${Fg.x}, ${Fg.y})`,

    // ── 参数 ──
    `rEcc = ${rEcc}`,
    `Lp = ${Lp}`,
    `rCrank = ${rCrank}`,
    `Lt = ${Lt}`,
    `Lsu = ${Lsu}`,
    `Lsl = ${Lsl}`,
    `L6 = ${L6}`,

    // ── 驱动角 θ (唯一输入, 1 DOF) ──
    `θ = 0°`,

    // ── Link 2: 偏心轴 O1→A ──
    `cEcc = Circle(O1, rEcc)`,
    `A = O1 + (rEcc * cos(θ), rEcc * sin(θ))`,

    // ── Link 3: 连杆 A→B (功能性连杆!) ──
    // B = 圆(A,Lp) ∩ 圆(O1,rCrank) → 取外侧交点
    `cPitman = Circle(A, Lp)`,
    `cBpath = Circle(O1, rCrank)`,
    `B = Intersect(cPitman, cBpath, 1)`,

    // ── Link 4: 肘板 B→C ──
    `cToggle = Circle(B, Lt)`,
    `cSwUpper = Circle(D, Lsu)`,
    `C = Intersect(cToggle, cSwUpper, 1)`,

    // ── Link 5: 动颚 CDE (三角形构件) ──
    // vDC = C - D (从D指向C)
    // E在DC反向延长线上, 从D向下延伸Lsl
    `vDC = C - D`,
    `E = D - (Lsl / Lsu) * vDC`,

    // ── Link 6: 拉杆弹簧 E→Pslider (P滑轨) ──
    // Pslider 在垂直导轨 x=x(Fg) 上, |Pslider E| = L6
    `dSq = L6^2 - (x(E) - x(Fg))^2`,
    `dRoot = If(dSq > 0, sqrt(dSq), 0)`,
    `Pslider = (x(Fg), y(E) - dRoot)`,

    // ── 机架线段 ──
    `gBase = Segment((-0.6, 0.2), (7.2, 0.2))`,
    `gJaw = Segment((-0.4, 0.2), (-0.4, 8.2))`,
    `sgSup1 = Segment(O1, (x(O1), 0.2))`,
    `sgSup2 = Segment(D, (x(D), 0.2))`,
    `sgSup3 = Segment(Fg, (x(Fg), 0.2))`,

    // ── 连杆线段 ──
    `sgEcc = Segment(O1, A)`,        // 偏心曲柄 (Link 2)
    `sgPitman = Segment(A, B)`,      // 连杆 (Link 3)
    `sgToggle = Segment(B, C)`,      // 肘板 (Link 4)
    `sgSwUp = Segment(C, D)`,        // 动颚上臂 (Link 5)
    `sgSwLo = Segment(D, E)`,        // 动颚下臂 (Link 5)
    `sgTension = Segment(E, Pslider)`, // 拉杆 (Link 6)

    // ── 导轨 ──
    `sgGuide = Segment((x(Fg), y(Fg) - 2.5), (x(Fg), y(Fg) + 1.8))`,

    // ── 破碎腔 ──
    `sgChamber = Segment((-0.4, 5.2), (x(D) - 0.4, y(D) - 0.5))`,
  ];

  console.log(`Building ${cmds.length} commands...`);
  for (const cmd of cmds) {
    try { await ggb.exec(cmd); process.stdout.write('.'); }
    catch(e) { console.log(`\nFAIL: ${cmd.substring(0,50)} → ${e.message}`); }
  }
  console.log('');

  // ═══════════════════════════════════════════
  // 样式
  // ═══════════════════════════════════════════
  const colors = {
    sgEcc: [0.95,0.50,0.10], sgPitman: [0.10,0.55,0.90],
    sgToggle: [0.90,0.15,0.25], sgSwUp: [0.05,0.72,0.35],
    sgSwLo: [0.05,0.72,0.35], sgTension: [0.60,0.28,0.78],
    sgGuide: [0.40,0.40,0.40], gBase: [0.22,0.22,0.22],
    gJaw: [0.22,0.22,0.22], sgSup1: [0.35,0.35,0.35],
    sgSup2: [0.35,0.35,0.35], sgSup3: [0.35,0.35,0.35],
    sgChamber: [0.55,0.55,0.55], cEcc: [0.65,0.65,0.65],
  };
  const thick = {
    sgEcc:3, sgPitman:4, sgToggle:4, sgSwUp:5, sgSwLo:5,
    sgTension:3, sgGuide:2, sgChamber:2,
    gBase:5, gJaw:6, sgSup1:2, sgSup2:2, sgSup3:2, cEcc:1,
  };
  for (const [l, c] of Object.entries(colors)) {
    try { await ggb.setColor(l,c[0],c[1],c[2]); } catch(e) {}
    if (thick[l]) try { await ggb.setLineThickness(l, thick[l]); } catch(e) {}
  }
  try { await ggb.exec('SetLineStyle("cEcc", 1)'); } catch(e) {} // 偏心圆虚线

  // 隐藏辅助对象
  for (const h of ['cPitman','cBpath','cToggle','cSwUpper','vDC','dSq','dRoot']) {
    try { await ggb.setVisible(h, false); } catch(e) {}
  }

  // 关节点
  const pts = [
    { p:'O1', sz:6, lbl:'O₁ 偏心轴' }, { p:'A', sz:5, lbl:'A 偏心销' },
    { p:'B', sz:6, lbl:'B 连杆-肘板' }, { p:'C', sz:5, lbl:'C 肘板-动颚' },
    { p:'D', sz:6, lbl:'D 动颚支点' }, { p:'E', sz:5, lbl:'E 拉杆连接' },
    { p:'Fg', sz:4, lbl:'F 导轨座' },
  ];
  for (const pt of pts) {
    try { await ggb.setPointSize(pt.p, pt.sz); await ggb.setColor(pt.p, 0.85,0.35,0); await ggb.setLabelVisible(pt.p, true); } catch(e) {}
  }
  try { await ggb.setPointSize('Pslider', 6); await ggb.setColor('Pslider', 0.6,0.3,0.8); await ggb.setLabelVisible('Pslider', true); } catch(e) {}

  // ═══════════════════════════════════════════
  // 动画
  // ═══════════════════════════════════════════
  try {
    await ggb.setVisible('θ', true);
    await ggb.setLabelVisible('θ', true);
    await ggb.setAnimating('θ', true);
    await ggb.setAnimationSpeed('θ', 0.5);
    console.log('Animation: θ driving eccentric');
  } catch(e) { console.log('Anim skip:', e.message); }

  // 轨迹
  try { await ggb.exec('SetTrace("C", true)'); } catch(e) {}
  try { await ggb.exec('SetTrace("E", true)'); } catch(e) {}
  try { await ggb.exec('SetTrace("Pslider", true)'); } catch(e) {}

  // ═══════════════════════════════════════════
  // 自验收
  // ═══════════════════════════════════════════
  const names = await ggb.getObjectNames();
  console.log(`\n=== Verification ===`);
  console.log(`Objects: ${names.length}`);

  const crit = ['A','B','C','E','Pslider','sgPitman','sgEcc','sgToggle','sgSwUp','sgSwLo','sgTension'];
  const miss = crit.filter(n => !names.includes(n));
  if (miss.length) console.log(`MISSING: ${miss.join(', ')}`);
  else console.log(`✓ All ${crit.length} critical objects present`);

  // 运动学验证
  const checks = [
    ['|O1A| = rEcc',   `Distance(O1, A) - rEcc`],
    ['|AB| = Lp',       `Distance(A, B) - Lp`],
    ['|O1B| = rCrank',  `Distance(O1, B) - rCrank`],
    ['|BC| = Lt',       `Distance(B, C) - Lt`],
    ['|CD| = Lsu',      `Distance(C, D) - Lsu`],
    ['|DE| = Lsl',      `Distance(D, E) - Lsl`],
    ['|E-Pslider| = L6',`Distance(E, Pslider) - L6`],
    ['Pslider on guide',`x(Pslider) - x(Fg)`],
    ['C,D,E collinear', `AreCollinear(C, D, E)`],
  ];
  console.log('\nKinematic checks (should be ~0):');
  for (const [desc, expr] of checks) {
    try {
      const val = await ggb.exec(expr);
      console.log(`  ${desc.padEnd(22)} = ${val}`);
    } catch(e) { console.log(`  ${desc.padEnd(22)} = ERR: ${e.message}`); }
  }

  // ── 导出 ──
  try {
    const sv = await ggb.save('G:/geogebra-web-mcp/data/jaw_crusher_6bar.ggb');
    console.log(`\n.ggb: ${sv.size} bytes`);
  } catch(e) { console.log('Save err:', e.message); }
  try {
    const pn = await ggb.exportPng('G:/geogebra-web-mcp/data/jaw_crusher_6bar.png', 2);
    console.log(`PNG: ${pn.saved}`);
  } catch(e) { console.log('PNG err:', e.message); }

  console.log('\nDone. 6-bar jaw crusher. θ drives A→B→C→E→Pslider.');
  setTimeout(async () => { await ggb.shutdown(); process.exit(0); }, 10000);
  process.on('SIGINT', async () => { await ggb.shutdown(); process.exit(0); });
}

main().catch(err => { console.error('Fatal:', err); process.exit(1); });
