import assert from 'node:assert/strict';

// Run with an ego-browser Page; no alternate browser or backend writes.
export async function checkAstryxLayout(page) {
  await page.goto('http://127.0.0.1:4190/tests/astryx-layout.html', { waitUntil: 'commit', timeout: 45000 });
  await page.waitForSelector('[data-case=legacy]', { timeout: 45000 });
  const checks = [];
  for (const width of [1440, 390]) {
    await page.cdp('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
    const geometry = await page.evaluate(() => {
      const box = node => { const r = node.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; };
      const cases = Object.fromEntries([...document.querySelectorAll('button[data-case]')].map(button => {
        const icon = button.querySelector('svg');
        const text = [...button.querySelectorAll('span')].find(s => s.textContent === '搜索文档' && !s.querySelector('svg'));
        return [button.dataset.case, { button: box(button), icon: icon && box(icon), text: text && box(text), overflow: button.scrollWidth - button.clientWidth }];
      }));
      const vertical = document.querySelector('[data-case=vertical] .cn-button-content');
      const verticalText = vertical.lastElementChild;
      return { cases, verticalText: box(verticalText), pageOverflow: document.documentElement.scrollWidth - innerWidth };
    });
    for (const name of ['legacy', 'slots']) {
      const { button, icon, text } = geometry.cases[name];
      assert.equal(button.h, 32, `${width}: ${name} height`);
      assert.ok(icon.x + icon.w <= text.x, `${width}: ${name} icon must precede text`);
      assert.ok(Math.abs(icon.y + icon.h / 2 - text.y - text.h / 2) < 1, `${width}: ${name} centered in one row`);
    }
    assert.equal(geometry.cases.icon.button.w, 32);
    assert.equal(geometry.cases.icon.button.h, 32);
    assert.ok(geometry.verticalText.y >= geometry.cases.vertical.icon.y + geometry.cases.vertical.icon.h, 'intentional vertical tab stays vertical');
    assert.ok(geometry.cases.rich.button.h >= 80, 'rich description expands instead of clipping');
    assert.equal(geometry.cases.long.overflow, 0, 'long title does not expand its button');
    assert.ok(geometry.pageOverflow <= 0, 'no page-wide overflow');
    checks.push({ width, geometry });
  }
  await page.click('[data-case=legacy]');
  await page.focus('[data-case=legacy]');
  await page.keyboard.press('Enter');
  await page.click('[data-case=submit]');
  // A programmatic click also must be blocked by Astryx's disabled guard.
  await page.evaluate(() => document.querySelector('[data-case=disabled]').click());
  assert.equal(await page.evaluate(() => document.querySelector('[data-case=counts]').textContent), '2/1');
  await page.hover('[data-case=icon]');
  await page.hover('[data-case=legacy]');
  await page.waitForFunction(() => [...document.querySelectorAll('[popover]')].some(e => e.matches(':popover-open')), undefined, { timeout: 3000 });
  assert.equal(await page.evaluate(() => document.querySelector('[data-case=legacy]').getBoundingClientRect().height), 32, 'tooltip must not change layout');
  return { result: 'PASS', checks, mouseAndKeyboard: '2 clicks, 1 submit, disabled click blocked', tooltip: 'opened without layout shift' };
}
