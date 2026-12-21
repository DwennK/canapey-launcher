import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { serviceStatus } from '../src/lib/bridge';
import { useServices } from '../src/lib/services';

vi.mock('../src/lib/bridge', () => ({ serviceStatus: vi.fn() }));

describe('Hosted service connections', () => {
  beforeEach(() => {
    const storage = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: storage.get.bind(storage), setItem: storage.set.bind(storage) });
    vi.mocked(serviceStatus).mockReset();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('persists only the address and checks the current session after restart', async () => {
    const services = useServices();
    await services.check('silo');
    expect(serviceStatus).not.toHaveBeenCalled();
    services.save('silo', 'https://movies.test/');
    vi.mocked(serviceStatus).mockResolvedValueOnce('connected').mockResolvedValueOnce('sign-in');
    await services.check('silo');
    expect(services.description('silo')).toBe('Connected · movies.test');
    const restored = useServices();
    expect(restored.status.silo).toBe('saved');
    await restored.check('silo');
    expect(restored.status.silo).toBe('sign-in');
    expect(restored.addresses.romm).toBe('');
  });

  it('ignores a late successful response from a replaced server', async () => {
    const services = useServices();
    services.save('romm', 'https://first.test/');
    vi.mocked(serviceStatus).mockResolvedValueOnce('connected');
    const previous = services.check('romm');
    services.save('romm', 'https://second.test/');
    await previous;
    expect(services.status.romm).toBe('saved');
    vi.mocked(serviceStatus).mockRejectedValueOnce(Error('closed'));
    await services.check('romm');
    expect(services.status.romm).toBe('unavailable');
  });

  it('waits for the Silo window to finish restoring the profile', async () => {
    vi.useFakeTimers();
    const services = useServices();
    services.save('silo', 'https://movies.test/');
    vi.mocked(serviceStatus).mockResolvedValueOnce('pending').mockResolvedValueOnce('connected');
    const check = services.check('silo');
    expect(services.status.silo).toBe('pending');
    await vi.runAllTimersAsync();
    await check;
    expect(services.status.silo).toBe('connected');
  });
});
