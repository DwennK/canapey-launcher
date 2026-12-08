// Run with Playwright on NODE_PATH and system Chrome installed.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

async function verifyKeyboard(page) {
  await page.getByRole('button', { name: 'Search keyboard' }).click();
  const field = page.locator('.keyboard-panel textarea');
  const left = page.getByRole('button', { name: 'Cursor left' });
  const right = page.getByRole('button', { name: 'Cursor right' });
  const range = () => field.evaluate(el => [el.selectionStart, el.selectionEnd]);
  await field.fill('ABCDE');
  for (const [arrow, expected] of [[left, 1], [right, 3]]) {
    await field.focus();
    await field.evaluate(el => el.setSelectionRange(1, 1));
    await field.press('Shift+ArrowRight');
    await field.press('Shift+ArrowRight');
    assert.deepEqual(await range(), [1, 3]);
    await arrow.click();
    assert.deepEqual(await range(), [expected, expected]);
  }
  await field.fill('💙');
  await left.click();
  assert.deepEqual(await range(), [0, 0]);
  await left.click();
  assert.deepEqual(await range(), [0, 0]);
  await right.click();
  assert.deepEqual(await range(), [2, 2]);
  await right.click();
  assert.deepEqual(await range(), [2, 2]);
  await page.locator('.keyboard-panel').getByRole('button', { name: 'Cancel', exact: true }).click();
}

async function verify(browser, url, viewport, installed = false) {
  const context = await browser.newContext({ viewport });
  try {
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(installed => {
      const key = 'canapey-ui-preview-v1';
      if (!localStorage.getItem(key)) {
        const apps = ['Zulu', 'Alpha', 'Netflix', 'Steam', ...(installed ? ['YouTube'] : []), ...Array.from({length: 19}, (_, i) => 'Game ' + i)]
          .map(name => ({
            id: name.toLowerCase(), name, theme: 'home', card: null, background: null, icon: null, source: 'Test',
            target: { kind: 'executable', value: 'C:/Apps/' + (name === 'YouTube' ? 'VacuumTube' : name) + '.exe', args: [], workingDir: null },
          }));
        localStorage.setItem(key, JSON.stringify({ version: 1, apps, selectedId: 'alpha',
          settings: { scale: 1, locale: 'en', motion: false, sound: false,
            library: { favorites: ['steam'], categories: {}, sort: 'custom' },
            remoteBindings: [
              { button: 'library', action: 'library', key: { code: 'F8', ctrl: false, alt: false, shift: false }, global: false, appId: null },
              { button: 'red', action: 'launch', key: { code: 'F9', ctrl: false, alt: false, shift: false }, global: true, appId: 'removed-app' },
            ],
          },
        }));
      }
      window.configWrites = [];
      const write = Storage.prototype.setItem;
      Storage.prototype.setItem = function (name, value) {
        if (name === key && this === localStorage) window.configWrites.push(JSON.parse(value));
        return write.call(this, name, value);
      };
    }, installed);
    await page.goto(url);
    const card = id => page.locator('[data-focus-key="app:' + id + '"]');
    const selectedId = () => page.locator('.app-card:focus').getAttribute('data-focus-key');
    const writes = () => page.evaluate(() => window.configWrites.map(c => c.selectedId));
    const ids = () => page.locator('.app-card').evaluateAll(cards => cards.map(c => c.dataset.focusKey.slice(4)));
    await page.locator('.ready .app-card:focus').waitFor();
    assert.equal(await selectedId(), 'app:alpha');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowLeft');
    assert.equal(await selectedId(), 'app:netflix');
    await page.waitForFunction(() => window.configWrites.length > 0);
    assert.deepEqual(await writes(), ['netflix']);
    await page.reload();
    await page.locator('.ready .app-card:focus').waitFor();
    assert.equal(await selectedId(), 'app:netflix');
    await page.keyboard.press('ArrowLeft');
    await page.reload();
    await page.locator('.ready .app-card:focus').waitFor();
    assert.equal(await selectedId(), 'app:alpha');

    const button = name => page.getByRole('button', { name, exact: true });
    const top = page.locator('.home-apps .cards.carousel');
    const rest = page.getByRole('group', { name: 'All apps' });
    assert.equal(await top.locator('.app-card').count(), 6);
    assert.equal(await button('Library').count(), 0);
    assert.equal(await page.getByText(/favorites?/i).count(), 0);
    const all = await ids();
    assert.equal(all.length, new Set(all).size);
    assert(all.includes(installed ? 'youtube' : 'catalog-youtube'));
    const scroll = page.locator('.home-scroll');
    const before = await selectedId();
    await page.keyboard.press('ArrowDown');
    await rest.locator('.app-card:focus').waitFor();
    await page.keyboard.press('ArrowUp');
    assert.equal(await selectedId(), before);
    await page.keyboard.press('F8');
    await rest.locator('.app-card:focus').waitFor();
    for (let i = 0; i < 16; i++) await page.keyboard.press('ArrowDown');
    assert(await scroll.evaluate(el => el.scrollTop > 0));
    assert(await page.locator('.app-card:focus').evaluate(el => {
      const rect = el.getBoundingClientRect(), port = el.closest('.home-scroll').getBoundingClientRect();
      return rect.top >= port.top && rect.bottom <= port.bottom + 1;
    }));
    if (process.env.HOME_QA_SHOTS) await page.screenshot({path:process.env.HOME_QA_SHOTS + '/all-' + viewport.width + '.png'});
    await page.keyboard.press('Escape');
    assert.equal(await selectedId(), before);
    assert.equal(await scroll.evaluate(el => el.scrollTop), 0);
    await scroll.hover();
    await page.mouse.wheel(0, 700);
    await page.waitForFunction(() => document.querySelector('.home-scroll').scrollTop > 100);
    await button('Home').click();
    assert.equal(await scroll.evaluate(el => el.scrollTop), 0);
    if (process.env.HOME_QA_SHOTS) await page.screenshot({path:process.env.HOME_QA_SHOTS + '/home-' + viewport.width + '.png'});
    await button('Add apps').click();
    const picker = page.getByRole('dialog', { name: 'Add apps' });
    const search = picker.getByRole('searchbox', { name: 'Search for an app' });
    await search.fill('spo');
    await page.setViewportSize({ width: viewport.width - 30, height: viewport.height - 80 });
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert(await search.evaluate(el => el === document.activeElement));
    await page.keyboard.type('t');
    assert.equal(await search.inputValue(), 'spot');
    assert.equal(await picker.locator('[data-app-row]').count(), 1);
    assert.match(await picker.locator('[data-app-row]').innerText(), /Spotify/);
    await page.setViewportSize(viewport);
    await verifyKeyboard(page);
    await picker.getByRole('button', { name: 'Cancel', exact: true }).click();
    await button('Settings').click();
    await button('Remote').click();
    await page.getByRole('combobox', { name: 'Button', exact: true }).selectOption('red');
    const app = page.getByRole('combobox', { name: 'App', exact: true });
    assert.equal(await app.inputValue(), 'removed-app');
    const countBefore = (await writes()).length;
    await button('Save').click();
    await page.getByRole('alert').filter({ hasText: 'Choose an app.' }).waitFor();
    assert.equal((await writes()).length, countBefore);
    await app.selectOption('steam');
    await button('Save').click();
    await page.getByText('Mapping saved.', { exact: true }).waitFor();
    const binding = await page.evaluate(() => window.configWrites.at(-1).settings.remoteBindings.find(item => item.button === 'red'));
    assert.equal(binding.appId, 'steam');
    assert.equal(binding.key.code, 'F9');
    await page.evaluate(() => {
      const config = JSON.parse(localStorage.getItem('canapey-ui-preview-v1'));
      config.apps = [];
      localStorage.setItem('canapey-ui-preview-v1', JSON.stringify(config));
    });
    await page.reload();
    await top.locator('.app-card:focus').waitFor();
    await page.keyboard.press('ArrowDown');
    await rest.locator('.app-card:focus').waitFor();
    await page.keyboard.press('ArrowUp');
    await top.locator('.app-card:focus').waitFor();
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

(async () => {
  const { createServer } = await import('vite');
  const server = await createServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
  try {
    await server.listen();
    const browser = await chromium.launch({ channel: 'chrome' });
    try {
      const url = server.resolvedUrls.local[0];
      await verify(browser, url, { width: 1440, height: 900 });
      await verify(browser, url, { width: 390, height: 844 }, true);
      console.log('PASS: selection writes and restoration, mapped All apps, vertical Home scrolling, unique cards, legacy favorites, Add search and resize focus, keyboard selections and remote reassignment.');
    } finally {
      await browser.close();
    }
  } finally {
    await server.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
