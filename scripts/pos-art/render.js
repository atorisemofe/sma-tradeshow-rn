// Renders the POS Shop SVG illustrations to 360×360 PNGs (120 pt tiles at @3x) with a transparent background.
// Usage: node scripts/pos-art/render.js SVG_DIR PNG_DIR [CONTACT_SHEET.png]
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

(async () => {
  const [svgDir, pngDir, sheet] = process.argv.slice(2);
  fs.mkdirSync(pngDir, { recursive: true });
  const files = fs.readdirSync(svgDir).filter(name => name.endsWith('.svg')).sort();
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 360, height: 360 } });
  for (const name of files) {
    const svg = fs.readFileSync(path.join(svgDir, name), 'utf8').replace('width="240" height="240"', 'width="360" height="360"');
    await page.setContent(`<html><body style="margin:0;background:transparent">${svg}</body></html>`);
    await page.locator('svg').screenshot({ path: path.join(pngDir, name.replace('.svg', '.png')), omitBackground: true });
  }
  if (sheet) {
    const cells = files
      .map(name => {
        const data = fs.readFileSync(path.join(pngDir, name.replace('.svg', '.png'))).toString('base64');
        return `<figure><img src="data:image/png;base64,${data}"><figcaption>${name.replace('.svg', '')}</figcaption></figure>`;
      })
      .join('');
    const sheetPage = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    await sheetPage.setContent(
      `<html><body style="margin:16px;font:14px sans-serif;display:grid;grid-template-columns:repeat(6,1fr);gap:12px">${cells}</body>` +
        '<style>figure{margin:0;text-align:center;background:#fff;border-radius:12px;padding:8px}img{width:160px}</style></html>',
    );
    await sheetPage.screenshot({ path: sheet, fullPage: true });
  }
  await browser.close();
  console.log(files.length);
})();
