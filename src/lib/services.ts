import { reactive } from 'vue';
import { serviceStatus, type ServiceStatus } from './bridge';
import { t } from './i18n';

export type ServerApp = 'silo' | 'romm';
const key = (app: ServerApp) => `canapey-${app}-server`;

export function useServices() {
  const addresses = reactive({
    silo: localStorage.getItem(key('silo')) ?? '',
    romm: localStorage.getItem(key('romm')) ?? '',
  });
  const status = reactive<Record<ServerApp, ServiceStatus>>({ silo: 'saved', romm: 'saved' });
  const generation = { silo: 0, romm: 0 };

  function save(app: ServerApp, address: string) {
    generation[app]++;
    localStorage.setItem(key(app), address);
    addresses[app] = address;
    status[app] = 'saved';
  }

  async function check(app: ServerApp) {
    const server = addresses[app];
    if (!server) return;
    const job = ++generation[app];
    status[app] = 'pending';
    for (let i = 0; i < 6 && generation[app] === job; i++) {
      const result = await serviceStatus(app, server).catch(() => 'unavailable' as const);
      if (generation[app] !== job) return;
      if (result !== 'pending') {
        status[app] = result;
        return;
      }
      await new Promise(resolve => setTimeout(resolve, 650));
    }
    if (generation[app] === job) status[app] = app === 'silo' ? 'sign-in' : 'saved';
  }

  function description(app: ServerApp) {
    const address = addresses[app];
    if (!address) return t('Set up a server');
    let host;
    try { host = new URL(address).host; } catch { return t('Enter a valid HTTP or HTTPS server address.'); }
    switch (status[app]) {
      case 'pending': return t('Checking {0}…', [host]);
      case 'connected': return t('Connected · {0}', [host]);
      case 'sign-in': return app === 'silo' ? t('Sign in and choose a profile · {0}', [host]) : t('Sign in · {0}', [host]);
      case 'unavailable': return t('Could not verify connection · {0}', [host]);
      default: return t('Server saved · Open to verify · {0}', [host]);
    }
  }
  return { addresses, status, description, check, save };
}
