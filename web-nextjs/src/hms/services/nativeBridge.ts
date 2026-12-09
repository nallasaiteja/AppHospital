export const isNativePlatform = (): boolean => false;
export const getNativePlatform = (): string => 'web';

export async function initNativeShell(_navigate: (path: string) => void): Promise<() => void> {
  return () => {};
}

export async function captureDocumentPhoto(): Promise<{ dataUrl: string; format: string } | null> {
  return null;
}

export async function shareContent(options: {
  title: string;
  text?: string;
  url?: string;
}): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.share) {
      await navigator.share(options);
      return true;
    }
    if (options.url && typeof navigator !== 'undefined' && navigator.clipboard) {
      await navigator.clipboard.writeText(options.url);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export const nativePreferences = {
  async set(key: string, value: string): Promise<void> {
    try {
      localStorage.setItem(key, value);
    } catch {}
  },
  async get(key: string): Promise<string | null> {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  async clearSensitiveSession(): Promise<void> {
    const keys = [
      'hms_active_hospital_id',
      'hms_selected_public_hospital_code',
      'hms_selected_public_hospital_name',
    ];
    for (const k of keys) {
      try {
        localStorage.removeItem(k);
      } catch {}
    }
  },
};

export async function registerForPushNotifications(
  _onToken?: (token: string) => void
): Promise<{ granted: boolean }> {
  return { granted: false };
}

export async function subscribeNetworkStatus(
  callback: (connected: boolean) => void
): Promise<() => void> {
  if (typeof window === 'undefined') return () => {};
  const onOnline = () => callback(true);
  const onOffline = () => callback(false);
  callback(navigator.onLine);
  window.addEventListener('online', onOnline);
  window.addEventListener('offline', onOffline);
  return () => {
    window.removeEventListener('online', onOnline);
    window.removeEventListener('offline', onOffline);
  };
}

export function registerHealthcareSafePwa(): void {
  return;
}
