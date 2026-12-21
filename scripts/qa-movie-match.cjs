// Build the movie_room_qa example with --no-default-features, then run against Vite.
// Real LAN relay on loopback. Only the Tauri IPC boundary and Silo API are fixtures.
const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const { createInterface } = require('node:readline');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const base = process.argv[2] || 'http://127.0.0.1:1420/';
const folder = process.env.QA_DIR || 'output/playwright/movie-match';
const button = (page, name) => page.getByRole('button', { name, exact: true });
const shot = async (page, name) => {
  await page.screenshot({ path: folder + '/' + name + '.png' });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
};
(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const relay = spawn(
    path.join(process.env.CARGO_TARGET_DIR || 'src-tauri/target', 'debug/examples/movie_room_qa'),
    [],
    { stdio: ['pipe', 'pipe', 'inherit'] },
  );
  const queue = [];
  createInterface({ input: relay.stdout }).on('line', (line) => queue.shift()(JSON.parse(line)));
  const errors = [];
  async function create(width, height, mobile = false) {
    const context = await browser.newContext({
      viewport: { width, height },
      isMobile: mobile,
      hasTouch: mobile,
      reducedMotion: 'reduce',
    });
    const page = await context.newPage();
    page.setDefaultTimeout(7500);
    page.on('pageerror', (e) => {
      errors.push(e.message);
      console.error(e.message);
    });
    page.on('console', (e) => {
      if (['warning', 'error'].includes(e.type())) {
        if (e.location().url === base + 'api/v2/catalog/query' && /responded with a status of (401|405) /.test(e.text())) return;
        errors.push(e.text());
        console.error(e.text().slice(0, 230));
      }
    });
    return page;
  }
  try {
    const tv = await create(1440, 900);
    const silo = await create(1440, 900);
    const films = ['Summer Lights', 'Over the Ridge', 'Northbound', 'Lost Reel', 'Seen It'].map(
      (title, i) => ({
        type: 'movie',
        content_id: 'private-id-' + i,
        title,
        year: 2022 + i,
        runtime: 92,
        genres: ['Drama', 'Adventure'],
        rating_imdb: 7.8,
        poster_url: '/art/' + ['dusk', 'night', 'home', 'silo', 'steam'][i] + '.webp',
        user_state: { played: i === 4 },
        overview:
          'An unlikely pair of friends follow a trail of old photographs through a mountain village, just before the last train leaves.',
        videos: [{ site: 'youtube', kind: 'trailer', site_key: '123456789ab' }],
        cast: [{ name: 'Alex Lane' }],
        versions: i === 3 ? [] : [{ path: 'secret-path' }],
      }),
    );
    let status = 401;
    const cursors = [];
    await silo.route('**/api/v2/**', (route) => {
      const u = new URL(route.request().url());
      assert.equal(route.request().headers().authorization, 'test-only');
      const movie = films.find((f) => u.pathname.endsWith('/' + f.content_id));
      if (movie || u.pathname === '/api/v2/probe') return route.fulfill({ json: movie ?? {} });
      if (u.pathname === '/api/v2/catalog') {
        assert.equal(status, 405);
        return route.fulfill({ json: { items: films } });
      }
      assert.equal(u.pathname, '/api/v2/catalog/query');
      assert.equal(route.request().method(), 'POST');
      const { cursor: next, limit, ...query } = route.request().postDataJSON();
      assert.deepEqual(query, { source: 'query', type: 'movie', match: 'all', groups: [], skip_total: true });
      assert([1, 100].includes(limit));
      if (status !== 200) return route.fulfill({ status, json: {} });
      if (limit === 1) return route.fulfill({ json: { items: [] } });
      cursors.push(next);
      return route.fulfill({
        json: {
          items: next ? films.slice(2) : films.slice(0, 2),
          page: { next_cursor: 'second', has_more: !next },
        },
      });
    });
    await silo.route('**/fixture', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<html></html>' }),
    );
    await silo.goto(base + 'fixture');
    await silo.addScriptTag({ content: fs.readFileSync('src-tauri/src/silo/continue-watching.js', 'utf8') });
    await silo.evaluate(async () => {
      localStorage.setItem('profile_id', 'qa');
      localStorage.setItem('refresh_token', 'not-a-token');
      await fetch('/api/v2/probe', { headers: { 'X-Profile-Id': 'qa', Authorization: 'test-only' } });
    });
    assert.equal(await silo.evaluate(() => window.canapeySiloStatus()), 'sign-in');
    status = 405;
    assert.equal(await silo.evaluate(async () => (await window.canapeyMovies()).movies.length), 5);
    status = 401;
    let invite,
      played,
      stopped = false;
    await tv.exposeFunction('bridge', async ({ cmd, ...args }) => {
      if (cmd === 'silo_movies')
        return silo.evaluate((args) => window.canapeyMovies(args.ids ? args : null), args);
      if (cmd === 'open_silo') {
        played = args;
        return;
      }
      if (cmd === 'stop_movie_room') stopped = true;
      const result = await new Promise((resolve) => {
        queue.push(resolve);
        relay.stdin.write(JSON.stringify({ cmd, ...args }) + '\n');
      });
      if (cmd === 'start_movie_room') invite = result;
      return result;
    });
    await tv.addInitScript(() => {
      localStorage.setItem('canapey-silo-server', 'https://fixture.test/');
      const callbacks = [],
        events = {};
      window.isTauri = true;
      window.returnHome = () => callbacks[events.home]({ payload: false });
      window.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener() {} };
      window.__TAURI_INTERNALS__ = {
        transformCallback: (fn) => callbacks.push(fn) - 1,
        unregisterCallback() {},
        convertFileSrc: (path) => path,
        async invoke(cmd, args = {}) {
          if (cmd === 'plugin:event|listen') return (events[args.event] = args.handler);
          if (cmd === 'bootstrap') {
            const config = (await import('/src/lib/types.ts')).defaults();
            Object.assign(config.settings, { locale: 'en', motion: false, sound: false });
            return { config, native: true, sessions: [], controller: null, version: '0.13.0' };
          }
          if (cmd === 'save_config') return args.config;
          if (cmd === 'list_monitors') return [];
          if (cmd === 'audio_state') return { outputs: [], defaultId: null, volume: null, muted: false };
          if (
            ['open_silo', 'silo_movies', 'start_movie_room', 'stop_movie_room', 'movie_exchange'].includes(
              cmd,
            )
          )
            return window.bridge({ cmd, ...args });
          return null;
        },
      };
    });
    await tv.goto(base);
    await tv.locator('.ready .app-card:focus').waitFor();
    await tv.keyboard.press('ArrowUp');
    if (await button(tv, 'Home').evaluate((el) => el === document.activeElement))
      await tv.keyboard.press('ArrowRight');
    assert(await button(tv, 'Movie Match').evaluate((el) => el === document.activeElement));
    await tv.keyboard.press('Enter');
    await tv.getByText(/Sign in to Silo, choose a profile/).waitFor();
    await button(tv, 'Open Silo').click();
    await tv.locator('dialog').waitFor({ state: 'detached' });
    assert.equal(played.server, 'https://fixture.test/');
    status = 200;
    assert.equal(await silo.evaluate(() => window.canapeySiloStatus()), 'connected');
    await tv.evaluate(() => window.returnHome());
    await tv.getByAltText('Scan to join').waitFor();
    assert.deepEqual(cursors, [undefined, 'second']);
    await shot(tv, 'lobby');
    assert.match(invite.url, /^http:\/\/127\.0\.0\.1:\d+\/#\w{32}$/);
    const phones = [await create(390, 844, true), await create(360, 740, true)];
    for (const [i, p] of phones.entries()) {
      p.on('websocket', (ws) =>
        ws.on('framereceived', ({ payload }) => {
          if (/private-id|secret-path|test-only|"votes"|not-a-token/.test(String(payload)))
            errors.push('Private data leaked');
        }),
      );
      await p.goto(invite.url);
      await p.getByRole('textbox').fill(i ? 'Lou' : 'Sam');
      if (!i) await shot(p, 'join');
      await button(p, 'Join movie night').click();
      await button(p, 'Feel something').click();
      await p.getByRole('checkbox').check();
      if (!i) await shot(p, 'preferences');
      await button(p, 'I’m ready').click();
      await p.getByText('You’re ready!').waitFor();
    }
    const [a, b] = phones;
    await tv.locator('button.primary:focus:enabled').waitFor();
    await tv.keyboard.press('Escape');
    await tv.getByText('End movie night?').waitFor();
    await tv.keyboard.press('Enter');
    await tv.locator('button.primary:focus:enabled').waitFor();
    await shot(tv, 'ready');
    await tv.keyboard.press('Enter');
    await a.getByText('1 / 3').waitFor();
    await shot(a, 'swipe');
    await button(a, 'Details').click();
    await a.getByText('Alex Lane').waitFor();
    assert.match(await a.getByText('Watch trailer', { exact: false }).getAttribute('href'), /youtube/);
    const box = await a.locator('.poster').boundingBox();
    await a.mouse.move(box.x + 30, box.y + 60);
    await a.mouse.down();
    await a.mouse.move(box.x + 140, box.y + 65, { steps: 5 });
    await a.mouse.up();
    await a.getByText('2 / 3').waitFor();
    await button(a, '↶ Undo').click();
    await a.getByText('1 / 3').waitFor();
    await a.getByRole('button', { name: /Super like$/ }).click();
    await a.getByText('2 / 3').waitFor();
    await a.reload();
    await a.getByText('2 / 3').waitFor();
    assert.equal(await a.getByRole('button', { name: /Super like$/ }).isDisabled(), true);
    await shot(tv, 'progress');
    for (const [i, p] of phones.entries()) {
      if (i) await p.getByRole('button', { name: /Yes$/ }).click();
      await p.getByText('2 / 3').waitFor();
      await p.getByRole('button', { name: /Yes$/ }).click();
      await p.getByText('3 / 3').waitFor();
      await button(p, 'Already seen').click();
    }
    await a.getByText('Pick your favorite').waitFor();
    await shot(tv, 'final');
    for (const p of phones) await p.locator('.choice').first().click();
    await button(tv, 'Save other picks (1)').click();
    await shot(tv, 'result');
    await shot(a, 'winner');
    await button(tv, 'Another round').click();
    for (const mode of ['Tournament', 'Quick Match']) {
      await button(tv, mode).click();
      for (const p of phones) await button(p, 'I’m ready').click();
      await button(tv, 'Start voting →').click();
      if (mode === 'Tournament') {
        for (let i = 0; i < 2; i++) {
          for (const p of phones) await p.locator('.choice').first().click();
          if (!i) await a.getByText('Pick your favorite').waitFor();
        }
        await button(tv, 'Another round').click();
      } else {
        for (const p of phones) await p.getByRole('button', { name: /Yes$/ }).click();
        await tv.locator('button.primary:focus:enabled').waitFor();
        await tv.keyboard.press('Enter');
      }
    }
    await tv.locator('dialog').waitFor({ state: 'detached' });
    assert.equal(played.mediaType, 'movie');
    assert.match(played.contentId, /^private-id-[012]$/);
    assert(stopped);
    for (const p of phones) await p.getByText('Room ended').waitFor();
    await assert.rejects(fetch(invite.url, { signal: AbortSignal.timeout(2000) }));
    assert.equal(await button(tv, 'Movie Match').evaluate((el) => el === document.activeElement), true);
    await tv.setViewportSize({ width: 390, height: 844 });
    await shot(tv, 'home-mobile');
    await button(tv, 'Movie Match').click();
    await tv.getByAltText('Scan to join').waitFor();
    await tv.getByText('Saved for later').waitFor();
    await shot(tv, 'lobby-mobile');
    await tv.keyboard.press('Escape');
    await tv.locator('dialog').waitFor({ state: 'detached' });
    await silo.evaluate(() => localStorage.setItem('profile_id', 'different'));
    assert.equal(await silo.evaluate(() => window.canapeySiloStatus()), null);
    assert.equal(await silo.evaluate(() => window.canapeyMovies()), null);
    assert.deepEqual(errors, []);
    console.log('Movie Match OK: 3 modes, reconnect, swipe, undo, private views, saved picks, play, close.');
  } finally {
    relay.stdin.end();
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
