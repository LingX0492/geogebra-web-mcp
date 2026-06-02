/**
 * Draw a standard four-bar linkage (crank-rocker mechanism) in GeoGebra.
 * Usage: node draw_four_bar.js
 */

const { GeoGebraController } = require('./ggb-controller.js');

async function main() {
  const ggb = new GeoGebraController();

  console.log('Connecting to GeoGebra...');
  const status = await ggb.connect();
  if (!status.connected) {
    console.error('Failed to connect:', status.error);
    process.exit(1);
  }
  console.log('Connected:', status.title);

  // Step 1: Set Algebra + Geometry view
  await ggb.setPerspective('AG');

  // Step 2: Create the four-bar linkage
  // A standard crank-rocker mechanism:
  //   Ground:  A(0,0) → D(4,0)   length = 4
  //   Crank:   A → B              length = 1.5
  //   Coupler: B → C              length = 3.5
  //   Rocker:  C → D              length = 2.5

  const commands = [
    // Fixed ground pivots
    'A = (0, 0)',
    'D = (4, 0)',

    // Crank circle (center A, radius 1.5)
    'cCrank = Circle(A, 1.5)',

    // Point B on crank circle (this is the driving point for animation)
    'B = Point(cCrank)',

    // Coupler and rocker circles
    'cCoupler = Circle(B, 3.5)',
    'cRocker = Circle(D, 2.5)',

    // Intersection point C (take the "upper" intersection)
    'C = Intersect(cCoupler, cRocker, 1)',

    // Draw the four links as segments
    'sGround = Segment(A, D)',
    'sCrank = Segment(A, B)',
    'sCoupler = Segment(B, C)',
    'sRocker = Segment(C, D)',

    // Trace path of coupler point (midpoint of BC) for the coupler curve
    'M = Midpoint(B, C)',
  ];

  console.log('Creating four-bar linkage...');
  for (const cmd of commands) {
    const result = await ggb.exec(cmd);
    console.log(`  ${cmd} → ${result}`);
  }

  // Step 3: Style the links
  const styles = [
    { label: 'sGround', color: [0.4, 0.4, 0.4], thickness: 4 },    // Dark gray thick
    { label: 'sCrank', color: [0.9, 0.3, 0.1], thickness: 3 },     // Red-orange
    { label: 'sCoupler', color: [0.1, 0.5, 0.9], thickness: 3 },   // Blue
    { label: 'sRocker', color: [0.1, 0.8, 0.2], thickness: 3 },    // Green
  ];

  for (const s of styles) {
    try {
      await ggb.setColor(s.label, s.color[0], s.color[1], s.color[2]);
      await ggb.setLineThickness(s.label, s.thickness);
      console.log(`  Styled ${s.label}`);
    } catch (e) {
      console.log(`  Style ${s.label} skipped: ${e.message}`);
    }
  }

  // Hide helper circles
  for (const obj of ['cCrank', 'cCoupler', 'cRocker']) {
    try { await ggb.setVisible(obj, false); } catch (e) { /* ignore */ }
  }

  // Step 4: Style points
  const points = ['A', 'D', 'B', 'C'];
  for (const p of points) {
    try {
      await ggb.setPointSize(p, 5);
      await ggb.setColor(p, 0, 0, 0);
    } catch (e) { /* ignore */ }
  }
  // Make B (crank driving point) bigger and red
  try { await ggb.setPointSize('B', 6); } catch (e) { /* ignore */ }
  try { await ggb.setColor('B', 0.9, 0.2, 0.1); } catch (e) { /* ignore */ }

  // Step 5: Start animation on B
  try {
    await ggb.setAnimating('B', true);
    await ggb.setAnimationSpeed('B', 0.5);
    console.log('Animation started on point B (speed: 0.5)');
  } catch (e) {
    console.log('Animation skipped:', e.message);
  }

  // Step 6: Get object list for verification
  const objectNames = await ggb.getObjectNames();
  console.log(`\nObjects created: ${objectNames.length}`);
  console.log(objectNames.join(', '));

  // Step 7: Save and export
  const savePath = 'G:/geogebra-web-mcp/data/four_bar_linkage.ggb';
  const pngPath = 'G:/geogebra-web-mcp/data/four_bar_linkage.png';

  const saveResult = await ggb.save(savePath);
  console.log(`\nSaved: ${saveResult.saved} (${saveResult.size} bytes)`);

  const exportResult = await ggb.exportPng(pngPath, 2);
  console.log(`PNG: ${exportResult.saved}`);

  // Keep browser alive for a moment to let animation run
  console.log('\nFour-bar linkage created successfully!');
  console.log('Press Ctrl+C to exit (browser will stay open for animation)...');

  // Don't exit immediately - let the animation run
  process.on('SIGINT', async () => {
    console.log('\nShutting down...');
    await ggb.shutdown();
    process.exit(0);
  });

  // Auto-exit after 10 seconds
  setTimeout(async () => {
    await ggb.shutdown();
    process.exit(0);
  }, 10000);
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
