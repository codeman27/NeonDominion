export function watchForUpdates(
  registration: ServiceWorkerRegistration,
  serviceWorkers: ServiceWorkerContainer,
  showUpdate: (activate: () => void) => void,
  reload: () => void,
): void {
  let updating = false;
  let hadController = !!serviceWorkers.controller;
  const prompt = () => showUpdate(() => {
    const waiting = registration.waiting;
    if (!waiting) { reload(); return; }
    updating = true;
    waiting.postMessage({ type: 'SKIP_WAITING' });
  });
  const checkWaiting = () => {
    if (registration.waiting && serviceWorkers.controller) prompt();
  };
  const watchInstalling = () => {
    const worker = registration.installing;
    if (!worker) return;
    worker.addEventListener('statechange', () => {
      if (worker.state === 'installed') checkWaiting();
    });
    if (worker.state === 'installed') checkWaiting();
  };
  registration.addEventListener('updatefound', watchInstalling);
  serviceWorkers.addEventListener('controllerchange', () => {
    if (updating) reload();
    else if (hadController && serviceWorkers.controller) prompt();
    hadController = !!serviceWorkers.controller;
  });
  watchInstalling();
  checkWaiting();
}

export function registerOfflineSupport(): void {
  navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { updateViaCache: 'none' })
    .then(registration => {
      let dismissed = false;
      let banner: HTMLElement | null = null;
      watchForUpdates(registration, navigator.serviceWorker, activate => {
        if (dismissed || banner) return;
        banner = document.createElement('aside');
        banner.className = 'update-banner';
        banner.setAttribute('role', 'status');
        banner.innerHTML = '<span>A new version is ready. Updating reloads the app; unsaved moves may be lost.</span><button type="button" class="update-now">UPDATE</button><button type="button" class="update-later">LATER</button>';
        const update = banner.querySelector<HTMLButtonElement>('.update-now')!;
        update.onclick = () => { update.disabled = true; activate(); };
        banner.querySelector<HTMLButtonElement>('.update-later')!.onclick = () => {
          dismissed = true;
          banner?.remove();
          banner = null;
        };
        document.body.append(banner);
      }, () => location.reload());

      const checkForUpdates = () => {
        if (navigator.onLine) registration.update().catch(error => console.error('Could not check for app updates:', error));
      };
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') checkForUpdates();
      });
      window.addEventListener('online', checkForUpdates);
      window.setInterval(checkForUpdates, 30 * 60 * 1000);
    })
    .catch(error => console.error('Offline support could not be installed:', error));
}
