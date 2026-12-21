// Isolated Chrome fixture: validates UI + IPC routing, never changes real audio/power.
async (page) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1440, height: 900 });
  const initial = await page.evaluate(async () => (await import('/src/lib/types.ts')).defaults());
  await page.addInitScript(initial => {
    const callbacks = new Map(),
      events = new Map();
    let next = 0;
    const config = {
      version: 1,
      apps: [],
      selectedId: null,
      settings: {
        ...initial.settings,
        locale: 'en',
        fullscreen: true,
        autostart: false,
        monitor: null,
        scale: 1,
        motion: false,
        sound: false,
        deadzone: 0.24,
        returnShortcut: "startBack",
        holdMs: 1200,
      },
    };
    window.isTauri = true;
    window.__audioQA = {
      calls: [],
      fail: false,
      state: {
        outputs: [
          { id: "tv", name: "TV du salon (HDMI)" },
          { id: "headset", name: "Casque sans fil" },
        ],
        defaultId: "tv",
        volume: 64,
        muted: false,
      },
      emit(action) {
        callbacks.get(events.get("input"))?.({
          event: "input",
          id: 1,
          payload: action,
        });
      },
    };
    window.__TAURI_EVENT_PLUGIN_INTERNALS__ = {
      unregisterListener: (event) => events.delete(event),
    };
    window.__TAURI_INTERNALS__ = {
      transformCallback: (fn) => {
        callbacks.set(++next, fn);
        return next;
      },
      unregisterCallback: (id) => callbacks.delete(id),
      convertFileSrc: (p) => p,
      invoke: async (cmd, args = {}) => {
        const qa = window.__audioQA;
        qa.calls.push({ cmd, args });
        if (cmd === "plugin:event|listen") {
          events.set(args.event, args.handler);
          return args.handler;
        }
        if (cmd === "list_monitors") return [];
        if (cmd === "apple_remote_status") return {
          available: true, running: false, networks: [], address: null, error: null,
          pairing: { pin: null, secondsRemaining: 0, devices: [] },
        };
        if (cmd === "bootstrap")
          return {
            config,
            native: true,
            version: "0.1.0",
            warning: null,
            sessions: [],
            controller: "Xbox (QA fixture)",
          };
        if (cmd === "save_config") return args.config;
        if (cmd === "audio_state") return structuredClone(qa.state);
        if (cmd === "change_audio") {
          await new Promise((r) => setTimeout(r, 50));
          if (qa.fail) throw Error("Sortie déconnectée — erreur de test");
          const c = args.change;
          if (c.kind === "volume") qa.state.volume = c.value;
          if (c.kind === "mute") qa.state.muted = c.value;
          if (c.kind === "output") {
            qa.state.defaultId = c.id;
            qa.state.volume = 30;
          }
          return structuredClone(qa.state);
        }
        if (cmd === "check_update") return { state: "disabled" };
        return null;
      },
    };
  }, initial);
  await page.reload();
  const assert = (v, m) => {
    if (!v) throw Error(m);
  };
  const emit = async (action) => {
    await page.evaluate((a) => window.__audioQA.emit(a), action);
    await page.waitForTimeout(80);
  };
  const accept = async () => {
    await emit("accept-down");
    await emit("accept-up");
  };
  const dialog = page.getByRole("dialog", {
    name: "Control Center",
    exact: true,
  });
  await page
    .getByRole("button", { name: "Quick controls", exact: true })
    .waitFor();
  await page.waitForFunction(() =>
    window.__audioQA.calls.some((call) => call.cmd === "audio_state"),
  );
  assert(
    await page.evaluate(() => {
      const calls = window.__audioQA.calls;
      const painted = calls.findIndex((call) => call.cmd === "frontend_painted");
      return painted >= 0 && painted < calls.findIndex((call) => call.cmd === "audio_state")
        && typeof calls[painted].args.timings.painted === "number";
    }),
    "Startup audio must wait until the first frames and timing report",
  );
  await page.waitForFunction(() => document.querySelector('.header-volume').textContent.includes('64'));
  assert(await page.locator('.audio-trigger').getAttribute('aria-description') === 'Volume 64%', 'Missing accessible volume');
  await page.screenshot({path:'output/playwright/audio-header-initial.png'});
  // Reach header with directional navigation only from the selected home card.
  const focusKey = () =>
    page.evaluate(
      () =>
        document.activeElement?.getAttribute("aria-label") ||
        document.activeElement?.textContent?.trim(),
    );
  await emit("home");
  await emit("up");
  await emit("up");
  for (let i = 0; i < 5 && (await focusKey()) !== "Quick controls"; i++)
    await emit("right");
  assert(
    (await focusKey()) === "Quick controls",
    "Audio button unreachable from cards: " + (await focusKey()),
  );
  await accept();
  await dialog.waitFor();
  assert(
    await page
      .locator("#quick-volume")
      .evaluate((el) => el === document.activeElement),
    "Volume should receive focus on entry",
  );
  await emit("right");
  await page.waitForFunction(() => window.__audioQA.state.volume === 66);
  assert(
    await page
      .locator("#quick-volume")
      .evaluate((el) => el === document.activeElement),
    "Volume lost focus",
  );
  await accept();
  await page.waitForFunction(() => window.__audioQA.state.muted);
  assert(await page.locator('.audio-trigger.is-muted').count() === 1, 'Muted header not updated');
  assert(await page.locator('.header-volume-track i').evaluate(el => el.style.width) === '0%', 'Muted meter not empty');
  assert((await dialog.locator(".panel-footer").innerText()).includes("Unmute"), "Missing unmute hint");
  await emit("down"); // output disclosure
  assert((await dialog.locator(".panel-footer").innerText()).includes("Choose"), "Wrong button hint");
  await accept(); // current output
  await emit("down"); // headset
  assert((await focusKey()).includes("Casque"), "Cannot navigate to headset");
  await accept();
  await page.waitForFunction(
    () => window.__audioQA.state.defaultId === "headset",
  );
  await page.screenshot({ path: "output/playwright/audio-desktop.png" });
  await accept(); // reopen the list at the new output
  await emit("down"); // refresh
  assert((await focusKey()).includes("Refresh outputs"), "Unexpected last quick control");
  assert(await dialog.getByRole('button', {name: 'Sleep', exact: true}).count() === 0, 'Sleep remains in quick controls');
  await emit("back");
  assert(await dialog.locator('.outputs-toggle:focus').count() === 1, 'Back must collapse the output list first');
  await emit("back");
  assert(
    (await focusKey()) === "Quick controls",
    "Panel close did not restore header focus",
  );
  await accept();
  // Keyboard follows the same navigation, slider needs no explicit edit mode.
  await page.keyboard.press("ArrowLeft");
  await page.waitForFunction(() => window.__audioQA.state.volume === 28);
  await page.keyboard.press("Escape");
  assert(
    (await focusKey()) === "Quick controls",
    "B/Esc must close directly from slider",
  );
  await accept();
  // Error visible, retry stays available, state remains factual.
  await page.evaluate(() => (window.__audioQA.fail = true));
  await page.locator("#quick-volume").focus();
  await emit("right");
  await page.getByRole("alert").waitFor();
  assert(
    (await page.locator("#quick-volume").inputValue()) === "28",
    "Volume did not recover after failure",
  );
  await page.evaluate(() => (window.__audioQA.fail = false));
  await dialog.locator(".outputs-toggle").click();
  await page.getByRole("button", { name: "Refresh outputs" }).click();
  await page.waitForFunction(() => !document.querySelector('[role="alert"]'));
  // Disconnect a focused output while the panel is open.
  await page
    .getByRole("button", { name: "Casque sans fil", exact: true })
    .focus();
  await page.evaluate(() => {
    window.__audioQA.state = {
      outputs: [],
      defaultId: null,
      volume: null,
      muted: false,
    };
  });
  await page.waitForFunction(() =>
    document.body.textContent.includes("No output connected."),
  );
  assert(
    await page.evaluate(
      () => !!document.activeElement.closest('[role="dialog"]'),
    ),
    "Focus lost after device removal",
  );
  assert(
    await page.locator("#quick-volume").isDisabled(),
    "No-device volume enabled",
  );
  assert(await page.locator('.header-volume').innerText() === '—', 'Unavailable volume must not show zero');
  await page.screenshot({ path: "output/playwright/audio-empty.png" });
  // Many long names, mobile bounds and scrolling.
  await page.evaluate(() => {
    window.__audioQA.state = {
      outputs: Array.from({ length: 9 }, (_, i) => ({
        id: "device-" + i,
        name: i
          ? "Casque Bluetooth sans fil — sortie audio secondaire " + i
          : "TV du salon (HDMI)",
      })),
      defaultId: "device-0",
      volume: 47,
      muted: false,
    };
  });
  await page.getByRole("button", { name: "Refresh outputs" }).click();
  await page.waitForFunction(() => document.querySelector("#quick-volume").value === "47");
  await page.setViewportSize({ width: 390, height: 844 });
  await dialog.locator('button[aria-label="Close"]').focus();
  await page.screenshot({ path: "output/playwright/audio-mobile.png" });
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    "Mobile horizontal overflow",
  );
  await emit("back");
  await emit("back");
  assert((await focusKey()) === "Quick controls", "Mobile close focus");
  for (const viewport of [{width:1440,height:900}, {width:390,height:844}, {width:320,height:740}]) {
    await page.setViewportSize(viewport);
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const power = page.locator('.topbar .power-button');
    assert(await page.locator('footer .power-button').count() === 0, 'Power remains in footer');
    const rect = await power.boundingBox();
    assert(rect && rect.y < 100 && rect.x + rect.width <= viewport.width, 'Power not at top right');
    assert(await page.locator('.top-right > :last-child').getAttribute('aria-label') === 'Power', 'Power is not last');
    const brand = await page.locator('.brand').boundingBox();
    const volume = await page.locator('.audio-trigger').boundingBox();
    assert(volume.y < brand.y + brand.height && volume.x >= brand.x + brand.width, 'Header wrapped or overlaps');
    await page.screenshot({path:`output/playwright/audio-header-${viewport.width}.png`});
  }
  await emit('home');
  await emit('up');
  await emit('up');
  for (let i = 0; i < 8 && await focusKey() !== 'Power'; i++) await emit('right');
  assert(await focusKey() === 'Power', 'Header power unreachable with controller');
  await accept();
  await page.getByRole('button', {name:'Sleep',exact:true}).click();
  await page.getByRole('dialog',{name:'Put the PC to sleep?'}).waitFor();
  await page.getByRole('button',{name:'Cancel',exact:true}).click();
  assert(!await page.evaluate(() => window.__audioQA.calls.some(c => c.cmd === 'power_action')), 'Power invoked without confirmation');
  await emit('back');
  assert((await focusKey()) === 'Power', 'Power menu did not restore header focus');
  await page.setViewportSize({ width: 1440, height: 900 });
  // Device shortcuts enter the requested page directly and restore focus on Back.
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.locator(".audio-trigger").click();
    for (const [index, route] of ["controls", "iphone"].entries()) {
      const shortcut = dialog.locator(".control-devices button").nth(index);
      await shortcut.click();
      await page.locator('[data-settings-page="' + route + '"]:focus-within').waitFor();
      await emit("back");
      await page.locator('[data-settings-route="' + route + '"]:focus').waitFor();
      await emit("back");
      assert(await shortcut.evaluate(el => el === document.activeElement), "Lost shortcut for " + route);
    }
    await dialog.locator(".control-actions button").last().click();
    await page.getByRole("button", { name: "Sleep", exact: true }).waitFor();
    await emit("back");
    assert(await dialog.locator('.control-actions button:last-child:focus').count(), "Power lost focus");
    await emit("back");
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.screenshot({ path: "output/playwright/audio-header.png" });
  assert(errors.length === 0, errors.join("\n"));
  return { passed: true, controller: "IPC fixture only", errors };
}
