import { chromium } from 'playwright';
import { resolve } from 'node:path';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1300, height: 900 } });
await page.goto('file://' + resolve('docs/mockups/menu-propuesta.html'));
const report = await page.evaluate(() => {
  const out = [];
  for (const id of ['desktop','phone']) {
    const frameEl = document.getElementById(id);
    const frame = frameEl.getBoundingClientRect();
    for (const k of frameEl.querySelectorAll('.detail,.actionbar,.brand,.sheet,.pedestal,.ship')) {
      const r = k.getBoundingClientRect();
      if (r.left < frame.left - 0.5 || r.right > frame.right + 0.5 || r.top < frame.top - 0.5 || r.bottom > frame.bottom + 0.5) out.push(id + ': FUERA -> ' + k.className);
    }
    const d = frameEl.querySelector('.detail');
    const a = frameEl.querySelector('.actionbar');
    if (d && a) { const dr = d.getBoundingClientRect(), ar = a.getBoundingClientRect(); if (dr.bottom > ar.top + 0.5) out.push(id + ': detalle pisa la barra (' + Math.round(dr.bottom - ar.top) + 'px)'); }
    if (d) { const dr = d.getBoundingClientRect(); if (d.scrollHeight > d.clientHeight + 1) out.push(id + ': el detalle desborda ' + (d.scrollHeight - d.clientHeight) + 'px'); }
  }
  const meters = document.querySelectorAll('.meter').length;
  out.push('barras de progreso: ' + meters + ' · scrollX=' + (document.documentElement.scrollWidth > document.documentElement.clientWidth));
  return out;
});
console.log('AUDIT');
console.log(report.join('\n'));
if (process.argv[2] === 'shot') {
  await page.setViewportSize({ width: 1300, height: 900 });
  await page.locator('#desktop').screenshot({ path: resolve('docs/mockups/menu-escritorio.png') });
  await page.locator('#phone').screenshot({ path: resolve('docs/mockups/menu-angosto.png') });
}
await browser.close();