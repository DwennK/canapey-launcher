// Run with Playwright on NODE_PATH, system Chrome and a local Vite server.
// Only the IPC boundary is simulated. Never sends input to the host OS.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

async function verify(browser, viewport) {
  const context = await browser.newContext({ viewport, reducedMotion: 'reduce' });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(4500);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', e => { if (['error','warning'].includes(e.type())) errors.push(e.text()); });
    await page.addInitScript(() => {
      const callbacks = [], events = {};
      window.isTauri = true;
      window.__CANAPEY_ASSIST__ = true;
      window.qa = { calls: [], input: payload => callbacks[events.input]({ payload }) };
      window.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener() {} };
      window.__TAURI_INTERNALS__ = {
        transformCallback: fn => callbacks.push(fn) - 1, unregisterCallback() {},
        async invoke(cmd, args) {
          if (cmd === 'plugin:event|listen') {
            if (args.event === 'input' && args.target.label !== 'assist') throw Error('Input must be scoped to Assist');
            return events[args.event] = args.handler;
          }
          if (cmd === 'assist_view') return {
            title: 'Sign in to Spotify', windows: ['Music', 'YouTube'], keyboard: location.hash === '#type',
            editable: true, canType: true, external: true, resizable: true, restart: true, accent: 'blue', scale: 1,
          };
          if (cmd === 'assist_action') window.qa.calls.push(JSON.parse(JSON.stringify(args)));
          if (cmd === 'audio_state' || cmd === 'change_audio') {
            if (args?.change) window.qa.audio = args.change;
            return { outputs: [{ id:'tv', name:'TV' }], defaultId:'tv', volume:42, muted:false };
          }
        },
      };
    });
    const base = process.argv[2] || 'http://127.0.0.1:1420/';
    const input = action => page.evaluate(a => window.qa.input(a), action);
    const button = name => page.getByRole('button', { name, exact: true });
    const focus = () => page.evaluate(() => document.activeElement.innerText?.trim() || document.activeElement.ariaLabel);
    const shot = async name => {
      if (process.env.QA_DIR) await page.screenshot({path:process.env.QA_DIR + '/' + name + '-' + viewport.width + '.png'});
      assert.equal(await page.evaluate(() => [...document.querySelectorAll('.panel')].every(el => el.scrollWidth <= el.clientWidth + 1)), true);
    };
    await page.goto(base);
    await button('Resume').waitFor();
    assert.equal(await focus(), 'Resume');
    await shot('assist');
    await input('down');
    await input('accept-down');
    await input('accept-up');
    await button('Type q').waitFor();
    await input('accept');
    await input('right');
    await input('accept');
    const field = page.locator('input[type=password]');
    assert.equal(await field.inputValue(), 'qw');
    await shot('keyboard');
    await button('123 / @').press('Enter');
    await button('Type é').press('Enter');
    assert.equal(await field.inputValue(), 'qwé');
    await shot('symbols');
    await input('back');
    assert.equal(await focus(), 'Keyboard');
    await input('down');
    await input('accept');
    assert.equal(await focus(), 'Music');
    await input('back');
    await input('down');
    await input('accept');
    assert.equal(await focus(), 'Maximize');
    await input('back');
    await input('down');
    await input('accept');
    await page.locator('input[type=range]:focus').waitFor();
    await input('right');
    assert.deepEqual(await page.evaluate(() => window.qa.audio), { kind:'volume', value:44, id:'tv' });
    await input('back');
    await input('down');
    await input('accept');
    assert.equal(await focus(), 'Cancel');
    await input('accept');
    await input('down');
    await input('accept');
    assert.equal(await focus(), 'Cancel');
    await input('back');
    assert.deepEqual(await page.evaluate(() => window.qa.calls), []);
    await button('Switch window').press('Enter');
    await input('down');
    await input('accept');
    assert.deepEqual(await page.evaluate(() => window.qa.calls), [{action:'switch',index:1}]);
    await page.goto(base + '?direct#type');
    await button('Type q').waitFor();
    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await button('Send text').press('Enter');
    assert.deepEqual(await page.evaluate(() => window.qa.calls), [{action:'type',text:'qw'}]);
    await page.goto(base + '?home');
    await button('Return Home').press('Enter');
    assert.deepEqual(await page.evaluate(() => window.qa.calls), [{action:'home'}]);
    assert.deepEqual(errors, []);
    console.log(viewport.width, 'Assist navigation, masked input, cancellation, audio, switching and direct keyboard passed');
  } finally { await context.close(); }
}

(async () => {
  const browser = await chromium.launch({channel:'chrome',headless:true});
  try {
    for (const viewport of [{width:1440,height:900},{width:390,height:844}]) await verify(browser, viewport);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
