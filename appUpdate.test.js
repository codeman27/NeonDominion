import { describe, expect, it, vi } from 'vitest';
import { watchForUpdates } from './src/ui/appUpdate';

function setup(hasController = true) {
  const registration = new EventTarget();
  registration.installing = null;
  registration.waiting = null;
  const serviceWorkers = new EventTarget();
  serviceWorkers.controller = hasController ? {} : null;
  const showUpdate = vi.fn();
  const reload = vi.fn();
  return { registration, serviceWorkers, showUpdate, reload };
}

describe('app update prompt', () => {
  it('offers an already waiting update and reloads only after the user activates it', () => {
    const s = setup();
    const waiting = { postMessage: vi.fn() };
    s.registration.waiting = waiting;
    watchForUpdates(s.registration, s.serviceWorkers, s.showUpdate, s.reload);
    expect(s.showUpdate).toHaveBeenCalledOnce();
    expect(s.reload).not.toHaveBeenCalled();
    s.showUpdate.mock.calls[0][0]();
    expect(waiting.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
    expect(s.reload).not.toHaveBeenCalled();
    s.serviceWorkers.dispatchEvent(new Event('controllerchange'));
    expect(s.reload).toHaveBeenCalledOnce();
  });

  it('prompts after a new worker finishes installing', () => {
    const s = setup();
    watchForUpdates(s.registration, s.serviceWorkers, s.showUpdate, s.reload);
    const worker = new EventTarget();
    worker.state = 'installing';
    s.registration.installing = worker;
    s.registration.dispatchEvent(new Event('updatefound'));
    expect(s.showUpdate).not.toHaveBeenCalled();
    s.registration.waiting = worker;
    worker.state = 'installed';
    worker.dispatchEvent(new Event('statechange'));
    expect(s.showUpdate).toHaveBeenCalledOnce();
  });

  it('does not prompt for the first installation, but prompts if another tab activates an update', () => {
    const s = setup(false);
    watchForUpdates(s.registration, s.serviceWorkers, s.showUpdate, s.reload);
    s.serviceWorkers.controller = {};
    s.serviceWorkers.dispatchEvent(new Event('controllerchange'));
    expect(s.showUpdate).not.toHaveBeenCalled();
    s.serviceWorkers.controller = {};
    s.serviceWorkers.dispatchEvent(new Event('controllerchange'));
    expect(s.showUpdate).toHaveBeenCalledOnce();
    s.showUpdate.mock.calls[0][0]();
    expect(s.reload).toHaveBeenCalledOnce();
  });
});
