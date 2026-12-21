// Run with playwright-cli run-code against Vite in an isolated Chrome session.
// Real browser preview, sample web shortcuts only; no native IPC/hardware mocks.
async (page) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({width:1440,height:1000});
  await page.evaluate(async () => {
    const {defaults} = await import('/src/lib/types.ts');
    const config = defaults();
    config.apps = [
      ['Netflix','netflix','https://www.netflix.com/'],
      ['Spotify','spotify','https://open.spotify.com/'],
      ['Steam','steam','https://store.steampowered.com/'],
      ['Internet','internet','https://www.wikipedia.org/'],
      ['LaunchBox','launchbox','https://www.launchbox-app.com/'],
      ['Plezy','plezy','https://github.com/edde746/plezy'],
      ['GOG','home','https://www.gog.com/'],
      ['VLC','home','https://www.videolan.org/'],
    ].map(([name,theme,value]) => ({id:`readme-${name.toLowerCase()}`,name,theme,target:{kind:'uri',value,args:[],workingDir:null},card:null,background:null,icon:null,source:'README sample web shortcut'}));
    config.selectedId = 'readme-netflix';
    config.settings.motion = false;
    config.settings.sound = false;
    localStorage.setItem('canapey-ui-preview-v1', JSON.stringify(config));
  });
  await page.reload();
  await page.locator('.launcher.ready').waitFor();
  const capture = async path => {
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all(Array.from(document.images).map(img => img.decode().catch(() => {})));
    });
    await page.waitForTimeout(300);
    await page.screenshot({path,animations:'disabled'});
  };
  await capture('docs/images/home.png');
  await page.keyboard.press("ArrowDown");
  await page.locator('.cards.grid .app-card:focus').waitFor();
  await page.getByRole('heading',{name:'All apps'}).evaluate(el => el.scrollIntoView({block:'start'}));
  await capture('docs/images/library.png');
  await page.getByRole('navigation',{name:"Main navigation"}).getByRole('button',{name:"Home",exact:true}).click();
  await page.locator('.app-card').filter({hasText:'Spotify'}).focus();
  await capture('docs/images/ambience.png');
  await page.getByRole('button',{name:"Settings",exact:true}).click();
  await page.getByRole('heading',{name:"Settings",exact:true}).waitFor();
  await page.getByRole('button',{name:"Ambience",exact:true}).click();
  await page.locator('[data-settings-page="ambience"]:focus-within').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('[data-settings-route="ambience"]:focus').waitFor();
  await capture('docs/images/settings.png');
  await page.getByRole('button',{name:"Remote",exact:true}).click();
  await page.getByRole('button',{name:"Set up essential buttons",exact:true}).click();
  await page.getByRole('button',{name:"Learn key",exact:true}).waitFor();
  await capture('docs/images/remote-setup.png');
  await page.setViewportSize({width:390,height:844});
  await capture('output/playwright/readme-remote-mobile.png');
  if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) throw new Error('Mobile horizontal overflow');
  if (errors.length) throw new Error(errors.join('\n'));
  return {screenshots:5,desktop:'1440x1000',mobileCheck:'390x844',errors,mode:'Browser preview with sample web shortcuts'};
}
