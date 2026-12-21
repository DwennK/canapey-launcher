// Isolated Chrome QA with an IPC fixture. No native Windows app is launched.
async (page) => {
  const errors = [];
  // Clear touch emulation left by a previous interrupted run.
  const initialCdp = await page.context().newCDPSession(page);
  await initialCdp.send("Emulation.setTouchEmulationEnabled", {
    enabled: false,
  });
  await initialCdp.detach();
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1440, height: 900 });
  const initial = await page.evaluate(async () => (await import('/src/lib/types.ts')).defaults());
  await page.addInitScript(initial => {
    const callbacks = new Map(),
      events = new Map();
    let id = 0;
    let config = {
      version: 1,
      selectedId: "spotify",
      apps: ["Spotify", "Internet", "Netflix"].map((name) => ({
        id: name.toLowerCase(),
        name,
        theme: name.toLowerCase(),
        target: {
          kind: "uri",
          value: "https://example.com/" + name,
          args: [],
          workingDir: null,
        },
        card: null,
        background: null,
        icon: null,
        source: "QA",
      })),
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
    window.__qa = {
      calls: [],
      resumeError: null,
      config: () => config,
      emit: (event, payload) =>
        callbacks.get(events.get(event))?.({ event, payload }),
    };
    window.__TAURI_EVENT_PLUGIN_INTERNALS__ = {
      unregisterListener: (event) => events.delete(event),
    };
    window.__TAURI_INTERNALS__ = {
      transformCallback: (fn) => {
        callbacks.set(++id, fn);
        return id;
      },
      unregisterCallback: (id) => callbacks.delete(id),
      convertFileSrc: (p) => p,
      invoke: async (cmd, args = {}) => {
        window.__qa.calls.push({ cmd, args });
        if (cmd === "plugin:event|listen") {
          events.set(args.event, args.handler);
          return args.handler;
        }
        if (cmd === "bootstrap")
          return {
            config,
            native: true,
            version: "0.1.0",
            sessions: [],
            controller: "Xbox QA",
            warning: null,
          };
        if (cmd === "save_config") {
          config = structuredClone(args.config);
          return config;
        }
        if (cmd === "launch_app")
          return {
            appId: args.id,
            name: args.id,
            status: "running",
            canForce: false,
          };
        if (cmd === "resume_app" && window.__qa.resumeError)
          throw new Error(window.__qa.resumeError);
        if (cmd === "close_app" && window.__qa.closeDuringConfirmation) {
          window.__qa.emit("home", true);
          window.__qa.emit("sessions", []);
        }
        if (cmd === "list_monitors") return [];
        if (cmd === "check_update") return { state: "disabled" };
        return null;
      },
    };
  }, initial);
  await page.reload();
  const card = (name) =>
    page
      .locator(".cards .app-card")
      .filter({ has: page.locator(".card-caption", { hasText: name }) });
  const dialog = () => page.getByRole("dialog");
  const assert = (ok, message) => {
    if (!ok) throw new Error(message);
  };
  const emit = async (action) => {
    await page.evaluate((a) => window.__qa.emit("input", a), action);
    await page.evaluate(() => new Promise(requestAnimationFrame));
  };
  const launches = () =>
    page.evaluate(
      () => window.__qa.calls.filter((c) => c.cmd === "launch_app").length,
    );
  const close = async () => {
    await page.keyboard.press("Escape");
    await dialog().waitFor({ state: "hidden" });
  };
  await card("Spotify").waitFor();
  await card("Spotify").focus();
  await page.keyboard.down("Enter");
  await page.waitForTimeout(200);
  assert((await launches()) === 0, "Launch happened on keydown");
  await page.keyboard.up("Enter");
  await page.waitForFunction(() =>
    window.__qa.calls.some((c) => c.cmd === "launch_app"),
  );
  assert((await launches()) === 1, "Short Enter must launch once");
  const resumes = () =>
    page.evaluate(
      () => window.__qa.calls.filter((c) => c.cmd === "resume_app"),
    );
  // Running sessions resume directly with no launch or intermediate panel.
  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(viewport);
    await card("Spotify").focus();
    const before = (await resumes()).length;
    await page.keyboard.down("Enter");
    assert((await resumes()).length === before, "Resume happened on keydown");
    await page.keyboard.up("Enter");
    await page.waitForFunction(
      (n) => window.__qa.calls.filter((c) => c.cmd === "resume_app").length === n,
      before + 1,
    );
    await emit("accept-down");
    await emit("accept-up");
    await card("Spotify").click();
    assert((await resumes()).length === before + 3, "Short inputs must resume once each");
    assert((await dialog().count()) === 0, "Direct resume opened a panel");
    for (const input of ["keyboard", "controller"]) {
      if (input === "keyboard") await page.keyboard.down("Enter");
      else await emit("accept-down");
      await page.getByRole("dialog", { name: "Actions for Spotify" }).waitFor();
      if (input === "keyboard") await page.keyboard.up("Enter");
      else await emit("accept-up");
      assert((await resumes()).length === before + 3, "Long press resumed the app");
      assert(await dialog().getByRole("button", { name: "Edit", exact: true }).isVisible(), "Edit action missing");
      assert(await dialog().getByRole("button", { name: "Close normally", exact: true }).isVisible(), "Close action missing");
      await close();
    }
    assert((await launches()) === 1, "Resuming must not relaunch");
  }
  assert((await resumes()).every((c) => c.args.id === "spotify"), "Wrong app resumed");
  await page.setViewportSize({ width: 1440, height: 900 });
  // Native errors remain visible without relaunching or losing card focus.
  await page.evaluate(() => { window.__qa.resumeError = "Resume unavailable in fixture"; });
  await page.keyboard.press("Enter");
  await page.getByText("Resume unavailable in fixture", { exact: true }).waitFor();
  assert(await card("Spotify").evaluate((e) => e === document.activeElement), "Resume error lost focus");
  const beforeFallback = (await resumes()).length;
  await page.evaluate(() => { window.__qa.resumeError = null; });
  for (const status of ["starting", "closing", "untracked"]) {
    await page.evaluate((status) => window.__qa.emit("sessions", [{
      appId: "spotify", name: "Spotify", status, canForce: false,
    }]), status);
    await page.keyboard.press("Enter");
    await dialog().waitFor();
    if (status === "untracked") {
      assert(await dialog().getByRole("button", { name: "Resume", exact: true }).count() === 0, "Untracked direct resume enabled");
      assert(await dialog().getByRole("button", { name: "Canapey Assist" }).isVisible(), "Shared window needs Assist");
    }
    await close();
  }
  assert((await resumes()).length === beforeFallback && (await launches()) === 1, "Fallback sessions resumed or relaunched");
  await page.evaluate(() => window.__qa.emit("sessions", []));
  await page.keyboard.down("Enter");
  await page.getByRole("dialog", { name: "Actions for Spotify" }).waitFor();
  await page.keyboard.down("Enter"); // OS repeat cannot activate the menu.
  await page.keyboard.up("Enter");
  assert((await launches()) === 1, "Long Enter must not launch");
  assert(await dialog().isVisible(), "Release activated a menu item");
  await page.screenshot({ path: "output/playwright/quick-desktop.png" });
  await close();
  assert(
    await card("Spotify").evaluate((e) => e === document.activeElement),
    "Focus not restored",
  );
  // Navigation and focus loss cancel an incomplete hold.
  await page.keyboard.down("Enter");
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(700);
  await page.keyboard.up("Enter");
  assert(
    (await dialog().count()) === 0 && (await launches()) === 1,
    "Navigation failed to cancel",
  );
  await page.keyboard.down("Enter");
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await page.waitForTimeout(700);
  await page.keyboard.up("Enter");
  assert((await dialog().count()) === 0, "Blur failed to cancel");
  // Controller press/release follows the same route.
  await card("Internet").focus();
  await emit("accept-down");
  await emit("accept-up");
  await page.waitForFunction(
    () => window.__qa.calls.filter((c) => c.cmd === "launch_app").length === 2,
  );
  await page.evaluate(() => window.__qa.emit("sessions", []));
  await emit("accept-down");
  await dialog().waitFor();
  await emit("accept-up");
  assert((await launches()) === 2, "Long controller press launched");
  await emit("back");
  await dialog().waitFor({ state: "hidden" });
  await emit("accept-down");
  await emit("accept-cancel");
  await page.waitForTimeout(700);
  await emit("accept-up");
  assert(
    (await dialog().count()) === 0 && (await launches()) === 2,
    "Disconnect/cancel activated",
  );
  await emit("options");
  await dialog().waitFor();
  await close();
  // Pointer holds and keyboard menu shortcuts must not activate the underlying card.
  await card("Internet").click({ delay: 720 });
  await dialog().waitFor();
  await close();
  await page.keyboard.press("Shift+F10");
  await dialog().waitFor();
  await close();
  assert((await launches()) === 2, "A menu gesture launched the card");
  // Right click targets the clicked card, then nested actions restore its focus.
  await card("Spotify").click({ button: "right" });
  await dialog().getByRole("button", { name: "Add to favorites", exact: true }).click();
  await page.waitForFunction(() => window.__qa.config().apps[0].favorite);
  assert(await card("Spotify").locator('.card-favorite').count() === 1, "Favorite marker missing");
  await dialog().getByRole("button", { name: "Edit", exact: true }).click();
  await page
    .getByRole("textbox", { name: "Name", exact: true })
    .fill("Spotify salon");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page
    .getByRole("dialog", { name: "Actions for Spotify salon" })
    .waitFor();
  await dialog().getByRole("button", { name: "Move", exact: true }).click();
  await dialog()
    .getByRole("button", { name: "Move later", exact: true })
    .click();
  await dialog()
    .getByRole("button", { name: "Move later", exact: true })
    .click();
  assert(
    (await page.evaluate(() => window.__qa.config().apps[2].name)) ===
      "Spotify salon",
    "Move not saved",
  );
  assert(
    await page
      .getByRole("button", { name: "Done", exact: true })
      .evaluate((e) => e === document.activeElement),
    "Move boundary lost focus",
  );
  await page.keyboard.press("Enter");
  await close();
  assert(
    await card("Spotify salon").evaluate((e) => e === document.activeElement),
    "Move lost selected card",
  );
  await card("Spotify salon").click({ button: "right" });
  await dialog().getByRole("button", { name: "Remove from favorites", exact: true }).click();
  await page.waitForFunction(() => !window.__qa.config().apps[2].favorite);
  await dialog()
    .getByRole("button", { name: "Remove card", exact: true })
    .click();
  assert(
    await page
      .getByRole("button", { name: "Cancel", exact: true })
      .evaluate((e) => e === document.activeElement),
    "Removal must focus cancel",
  );
  await page.keyboard.press("Enter");
  await dialog()
    .getByRole("button", { name: "Remove card", exact: true })
    .click();
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await dialog().waitFor({ state: "hidden" });
  assert((await card("Spotify salon").count()) === 0, "Removal failed");
  // Running / untracked sessions expose only the applicable actions.
  await page.evaluate(() =>
    window.__qa.emit("sessions", [
      {
        appId: "internet",
        name: "Internet",
        status: "running",
        canForce: true,
      },
    ]),
  );
  await card("Internet").click({ button: "right" });
  await dialog()
    .getByRole("button", { name: "Resume", exact: true })
    .click();
  await dialog()
    .getByRole("button", { name: "Close normally", exact: true })
    .click();
  await dialog().waitFor({ state: "hidden" });
  await card("Internet").click({ button: "right" });
  await dialog()
    .getByRole("button", { name: "Force close", exact: true })
    .click();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.evaluate(() =>
    window.__qa.emit("sessions", [
      {
        appId: "internet",
        name: "Internet",
        status: "untracked",
        canForce: false,
      },
    ]),
  );
  assert(
    await dialog()
      .getByRole("button", { name: "Resume", exact: true })
      .isDisabled(),
    "Untracked resume enabled",
  );
  assert(
    await dialog()
      .getByRole("button", { name: "Stop tracking", exact: true })
      .isVisible(),
    "Untracked label missing",
  );
  await close();
  // Menus grow when an app is running; include the desktop zoom breakpoint.
  for (const viewport of [{width:1440,height:900},{width:1920,height:1080},{width:1920,height:720},{width:390,height:550}]) {
    await page.setViewportSize(viewport);
    await page.evaluate(() => window.__qa.emit('sessions', [{appId:'internet',name:'Internet',status:'running',canForce:false}]));
    await card('Internet').focus();
    await page.keyboard.down('Enter');await dialog().waitFor();await page.keyboard.up('Enter');
    await page.evaluate(() => window.__qa.emit('sessions', [{appId:'internet',name:'Internet',status:'closing',canForce:true}]));
    await page.getByRole('button',{name:'Force close',exact:true}).waitFor();
    await page.waitForFunction(() => {const r=document.querySelector('.quick-panel')?.getBoundingClientRect();return r&&r.top>=15&&r.bottom<=innerHeight-15&&r.left>=15&&r.right<=innerWidth-15;});
    const last = page.getByRole('button',{name:'Remove card',exact:true});
    await last.focus();await last.scrollIntoViewIfNeeded();
    const bottom=await last.boundingBox();assert(bottom.y+bottom.height<=viewport.height-15,'Last action is clipped');
    await page.screenshot({path:`output/playwright/quick-contained-${viewport.width}x${viewport.height}.png`});
    await close();
  }
  await page.setViewportSize({width:1440,height:900});
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  await page.getByRole('button',{name:'Close settings',exact:true}).click();
  await dialog().waitFor({state:'hidden'});
  assert(await page.locator('main').getAttribute('data-card-focus')==='false','Card remains highlighted with header focus');
  assert(await page.locator('.app-card.selected .card-visual').evaluate(el=>getComputedStyle(el,'::after').borderTopColor)==='rgba(0, 0, 0, 0)','Card still has a focus ring');
  await card('Internet').focus();await page.keyboard.press('F1');await page.keyboard.press('Escape');
  await dialog().waitFor({state:'hidden'});
  assert(await page.locator('main').getAttribute('data-card-focus')==='true','Card focus not restored after keyboard settings');
  // Grid, outside dismissal and touch in a real emulated touch surface.
  await card("Internet").focus();
  await page.keyboard.press("ArrowDown");
  await card("Internet").click({ button: "right" });
  await page.screenshot({ path: "output/playwright/quick-grid.png" });
  await page.mouse.click(1400, 30);
  await dialog().waitFor({ state: "hidden" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => window.__qa.emit("sessions", []));
  await card("Internet").focus();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true });
  const touch = async (type, x, y) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints:
        type === "touchEnd" || type === "touchCancel" ? [] : [{ x, y }],
    });
  let rect = await card("Internet").boundingBox();
  await touch("touchStart", rect.x + rect.width / 2, rect.y + rect.height / 2);
  await dialog().waitFor();
  await touch("touchEnd");
  assert((await launches()) === 2, "Touch long press launched");
  const bounds = await dialog().boundingBox();
  assert(
    bounds.x >= 0 &&
      bounds.x + bounds.width <= 390 &&
      bounds.y + bounds.height <= 844,
    "Mobile menu outside viewport",
  );
  await page.screenshot({ path: "output/playwright/quick-mobile.png" });
  await close();
  rect = await card("Internet").boundingBox();
  await touch("touchStart", rect.x + 20, rect.y + 30);
  await touch("touchMove", rect.x + 65, rect.y + 30);
  await page.waitForTimeout(700);
  await touch("touchEnd");
  assert(
    (await dialog().count()) === 0 && (await launches()) === 2,
    "Touch scroll opened menu or launched",
  );
  rect = await card("Internet").boundingBox();
  await touch("touchStart", rect.x + 30, rect.y + 30);
  await touch("touchEnd");
  await page.waitForFunction(
    () => window.__qa.calls.filter((c) => c.cmd === "launch_app").length === 3,
  );
  await cdp.detach();
  // Automatic return after an app exits preserves Diagnostic; explicit Home still exits.
  for (const viewport of [{width:1440,height:900}, {width:390,height:844}]) {
    await page.setViewportSize(viewport);
    await page.keyboard.press('F1');
    await page.getByRole('button',{name:'Diagnostics',exact:true}).click();
    const running = {appId:'internet',name:'Internet',status:'running',canForce:true};
    await page.evaluate(session => window.__qa.emit('sessions',[session]), running);
    await page.locator('.session-detail').getByRole('button',{name:'Close',exact:true}).click();
    // The tracker sends Home first, then the refreshed list, after close_app returns.
    await page.evaluate(() => { window.__qa.emit('home',true); window.__qa.emit('sessions',[]); });
    await page.locator('.session-detail').waitFor({state:'hidden'});
    assert(await page.getByRole('heading',{name:'Diagnostics',exact:true}).isVisible(), 'Diagnostic closed after normal app exit');
    assert(await dialog().evaluate(el => el.contains(document.activeElement)), 'Focus lost after removed session');
    await page.screenshot({path:`output/playwright/diagnostic-close-${viewport.width}.png`});
    await page.evaluate(session => { window.__qa.emit('sessions',[session]); window.__qa.closeDuringConfirmation=true; }, running);
    await page.locator('.session-detail').getByRole('button',{name:'Force close',exact:true}).click();
    await page.getByRole('button',{name:'Force close',exact:true}).click();
    await page.getByRole('heading',{name:'Diagnostics',exact:true}).waitFor();
    assert(await page.locator('.session-detail').count() === 0, 'Forced session still present');
    await page.evaluate(() => { window.__qa.closeDuringConfirmation=false; window.__qa.emit('home',false); });
    await dialog().waitFor({state:'hidden'});
  }
  assert(errors.length === 0, errors.join("\n"));
  return {
    result: "passed",
    viewports: ["1440x900", "1920x1080", "1920x720", "390x550", "390x844"],
    errors,
    launches: await launches(),
    nativeHardware: "not tested",
  };
}
