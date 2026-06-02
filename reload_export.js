/**
 * Reload the GGB file, zoom to fit, and export fresh PNG.
 */
const { GeoGebraController } = require('./ggb-controller.js');
const fs = require('fs');

async function main() {
  const ggb = new GeoGebraController();
  console.log('Connecting...');
  const status = await ggb.connect();
  if (!status.connected) { console.error('Failed:', status.error); process.exit(1); }
  console.log('Connected:', status.title);

  // Read and load the saved GGB file
  const ggbPath = 'C:/Users/QZH04/Desktop/geogebra_mechanism/mechanism_diagram.ggb';
  const b64 = fs.readFileSync(ggbPath).toString('base64');
  console.log('Loading GGB file...');
  await ggb.page.evaluate((data) => ggbApplet.setBase64(data), b64);
  console.log('Loaded.');

  // Wait a moment for rendering
  await new Promise(r => setTimeout(r, 2000));

  // Reset to fit
  await ggb.page.evaluate(() => {
    try { ggbApplet.reset(); } catch(e) {}
  });
  await new Promise(r => setTimeout(r, 1000));

  // Set view to Geometry only for cleaner export
  await ggb.setPerspective('AG');
  await new Promise(r => setTimeout(r, 1500));

  // Export fresh PNG
  const pngPath = 'C:/Users/QZH04/Desktop/geogebra_mechanism/mechanism_diagram.png';
  const result = await ggb.exportPng(pngPath, 3);  // higher scale
  console.log('PNG exported:', result.saved);

  await ggb.shutdown();
  console.log('Done.');
}

main().catch(err => { console.error('Fatal:', err); process.exit(1); });
