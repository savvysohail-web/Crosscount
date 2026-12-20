import { registerSW } from 'virtual:pwa-register';

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  prompt(): Promise<void>;
}

interface NavigatorWithStandalone extends Navigator {
  standalone?: boolean;
}

export interface PWAState {
  isInstallable: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  needRefresh: boolean;
  offlineReady: boolean;
  isUpdating: boolean;
  updateError: string | null;
}

type PWAListener = () => void;

const PRECACHE_PREFIX = 'crosscount-precache-';
const UPDATE_TIMEOUT_MS = 5000;

const listeners = new Set<PWAListener>();

let state: PWAState = {
  isInstallable: false,
  isInstalled: false,
  isIOS: false,
  needRefresh: false,
  offlineReady: false,
  isUpdating: false,
  updateError: null,
};

let initialized = false;
let swRegistered = false;
let deferredPrompt: BeforeInstallPromptEvent | null = null;
let updateSWFn: ((reloadPage?: boolean) => Promise<void>) | null = null;
let registrationRef: ServiceWorkerRegistration | null = null;
let hadController = false;
let controllerChangedExternally = false;
let userRequestedUpdate = false;
let reloading = false;
let updateTimeoutTimer: number | null = null;
let waitingStateCleanup: (() => void) | null = null;

function notify(): void {
  for (const listener of listeners) {
    listener();
  }
}

function setState(patch: Partial<PWAState>): void {
  let changed = false;
  for (const key of Object.keys(patch) as Array<keyof PWAState>) {
    if (state[key] !== patch[key]) {
      changed = true;
      break;
    }
  }
  if (!changed) return;
  state = { ...state, ...patch };
  notify();
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as NavigatorWithStandalone;
  if (nav.standalone === true) return true;
  if (typeof window.matchMedia === 'function') {
    return window.matchMedia('(display-mode: standalone)').matches;
  }
  return false;
}

function detectIOS(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (/iphone|ipad|ipod/i.test(ua)) return true;
  return navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
}

function clearPendingUpdateWatchers(): void {
  if (updateTimeoutTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(updateTimeoutTimer);
    updateTimeoutTimer = null;
  }
  if (waitingStateCleanup) {
    waitingStateCleanup();
    waitingStateCleanup = null;
  }
}

function triggerReloadOnce(): void {
  if (!userRequestedUpdate || reloading || typeof window === 'undefined') return;
  reloading = true;
  clearPendingUpdateWatchers();
  window.location.reload();
}

function failUpdate(message: string): void {
  clearPendingUpdateWatchers();
  userRequestedUpdate = false;
  setState({ isUpdating: false, updateError: message });
}

async function hasConfirmedPrecache(scope: string): Promise<boolean> {
  if (typeof caches === 'undefined') return false;
  try {
    const cacheNames = await caches.keys();
    const precacheNames = cacheNames.filter((name) => name.startsWith(PRECACHE_PREFIX));
    if (precacheNames.length === 0) return false;
    const expectedIndexPrefix = new URL('index.html', scope).href;
    for (const name of precacheNames) {
      const cache = await caches.open(name);
      const keys = await cache.keys();
      const hasIndex = keys.some((req) => req.url.startsWith(expectedIndexPrefix));
      const hasScript = keys.some((req) => /\.js(?:$|\?)/.test(req.url));
      if (hasIndex && hasScript) return true;
    }
    return false;
  } catch {
    return false;
  }
}

function verifyOfflineReady(registration: ServiceWorkerRegistration): void {
  void hasConfirmedPrecache(registration.scope).then((confirmed) => {
    if (confirmed) {
      setState({ offlineReady: true });
    }
  });
}

export function getPWAState(): PWAState {
  return state;
}

export function subscribePWAState(listener: PWAListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function initPWA(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  setState({
    isInstalled: detectStandalone(),
    isIOS: detectIOS(),
  });

  if (typeof window.matchMedia === 'function') {
    const mediaQuery = window.matchMedia('(display-mode: standalone)');
    const handleDisplayModeChange = (event: MediaQueryListEvent) => {
      if (event.matches) {
        deferredPrompt = null;
        setState({ isInstalled: true, isInstallable: false });
      } else {
        setState({ isInstalled: detectStandalone() });
      }
    };
    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleDisplayModeChange);
    }
  }

  window.addEventListener('beforeinstallprompt', (event: Event) => {
    const promptEvent = event as BeforeInstallPromptEvent;
    if (typeof promptEvent.prompt !== 'function') return;
    event.preventDefault();
    deferredPrompt = promptEvent;
    if (!state.isInstalled) {
      setState({ isInstallable: true });
    }
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    setState({ isInstalled: true, isInstallable: false });
  });

  if (!import.meta.env.PROD || swRegistered || !('serviceWorker' in navigator)) {
    return;
  }
  swRegistered = true;
  hadController = Boolean(navigator.serviceWorker.controller);

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (userRequestedUpdate) {
      triggerReloadOnce();
    } else if (hadController) {
      controllerChangedExternally = true;
      setState({ needRefresh: true, updateError: null });
    }
    hadController = true;
  });

  try {
    updateSWFn = registerSW({
      immediate: false,
      onNeedRefresh() {
        setState({ needRefresh: true, updateError: null });
      },
      onOfflineReady() {
        setState({ offlineReady: true });
      },
      onNeedReload() {
        if (userRequestedUpdate) {
          triggerReloadOnce();
        } else {
          controllerChangedExternally = true;
          setState({ needRefresh: true, updateError: null });
        }
      },
      onRegisteredSW(_swUrl, registration) {
        if (!registration) return;
        registrationRef = registration;
        if (registration.waiting) {
          setState({ needRefresh: true });
        }
        const active = registration.active;
        if (active?.state === 'activated') {
          verifyOfflineReady(registration);
        } else if (active?.state === 'activating') {
          const handleActivate = () => {
            if (active.state === 'activated') {
              active.removeEventListener('statechange', handleActivate);
              verifyOfflineReady(registration);
            }
          };
          active.addEventListener('statechange', handleActivate);
        }
      },
      onRegisterError(error) {
        console.warn('Service worker registration failed:', error);
      },
    });
  } catch (error) {
    console.warn('Service worker registration failed:', error);
  }
}

export async function promptPWAInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  const promptEvent = deferredPrompt;
  if (!promptEvent) {
    setState({ isInstallable: false });
    return 'unavailable';
  }

  deferredPrompt = null;
  setState({ isInstallable: false });

  try {
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    if (choice.outcome === 'accepted') {
      setState({ isInstalled: true, isInstallable: false });
      return 'accepted';
    }
    return 'dismissed';
  } catch (error) {
    console.warn('Install prompt failed:', error);
    return 'unavailable';
  }
}

export async function applyPWAUpdate(): Promise<void> {
  if (reloading || state.isUpdating || typeof window === 'undefined') return;
  userRequestedUpdate = true;
  setState({ isUpdating: true, updateError: null });

  if (!('serviceWorker' in navigator)) {
    failUpdate('Updates are not supported in this browser session.');
    return;
  }

  // Another tab already activated the new worker; reload cleanly into it.
  if (controllerChangedExternally) {
    triggerReloadOnce();
    return;
  }

  try {
    const registration =
      registrationRef ?? (await navigator.serviceWorker.getRegistration());
    const waitingWorker = registration?.waiting ?? null;

    if (!waitingWorker) {
      if (registration?.installing) {
        failUpdate('The update is still downloading. Try again in a moment.');
      } else {
        clearPendingUpdateWatchers();
        userRequestedUpdate = false;
        setState({ needRefresh: false, isUpdating: false, updateError: null });
      }
      return;
    }

    const handleWaitingStateChange = () => {
      if (waitingWorker.state === 'redundant') {
        failUpdate('The update could not be applied. You can keep playing or reload later.');
      } else if (waitingWorker.state === 'activated' && !hadController) {
        // First-visit uncontrolled page does not emit controllerchange on skipWaiting.
        triggerReloadOnce();
      }
    };
    waitingWorker.addEventListener('statechange', handleWaitingStateChange);
    waitingStateCleanup = () => {
      waitingWorker.removeEventListener('statechange', handleWaitingStateChange);
    };

    updateTimeoutTimer = window.setTimeout(() => {
      failUpdate('The update did not finish yet. You can keep playing or try again.');
    }, UPDATE_TIMEOUT_MS);

    try {
      if (updateSWFn) {
        await updateSWFn(true);
      } else {
        waitingWorker.postMessage({ type: 'SKIP_WAITING' });
      }
    } catch {
      waitingWorker.postMessage({ type: 'SKIP_WAITING' });
    }
  } catch (error) {
    console.warn('Applying service worker update failed:', error);
    failUpdate('The update could not be started. You can keep playing or reload later.');
  }
}
