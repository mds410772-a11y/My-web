import { useCallback, useEffect, useState } from 'react';

const NOTIF_PREF_KEY = 'gold_ai_signal_notif_enabled';
const SENT_KEYS_KEY = 'gold_ai_signal_notif_sent_keys';
const MAX_SENT_KEYS = 200;

export function useNotifications() {
  const supported = typeof window !== 'undefined' && 'Notification' in window;
  const [permission, setPermission] = useState<NotificationPermission>(
    supported ? Notification.permission : 'denied'
  );
  const [enabled, setEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem(NOTIF_PREF_KEY) === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (supported) setPermission(Notification.permission);
  }, [supported]);

  const toggleNotifications = useCallback(async () => {
    if (!supported) return false;
    if (enabled) {
      setEnabled(false);
      localStorage.setItem(NOTIF_PREF_KEY, 'false');
      return false;
    }
    let perm = Notification.permission;
    if (perm === 'default') {
      perm = await Notification.requestPermission();
      setPermission(perm);
    }
    if (perm === 'granted') {
      setEnabled(true);
      localStorage.setItem(NOTIF_PREF_KEY, 'true');
      return true;
    }
    setEnabled(false);
    localStorage.setItem(NOTIF_PREF_KEY, 'false');
    return false;
  }, [supported, enabled]);

  const notifyOnce = useCallback(
    (dedupeKey: string, title: string, body: string) => {
      if (!supported || !enabled || Notification.permission !== 'granted') return false;
      try {
        const raw = localStorage.getItem(SENT_KEYS_KEY);
        const list: string[] = raw ? JSON.parse(raw) : [];
        if (list.includes(dedupeKey)) return false;

        new Notification(title, {
          body,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          tag: dedupeKey,
        });

        const next = [...list.slice(-(MAX_SENT_KEYS - 1)), dedupeKey];
        localStorage.setItem(SENT_KEYS_KEY, JSON.stringify(next));
        return true;
      } catch {
        return false;
      }
    },
    [supported, enabled]
  );

  return {
    supported,
    permission,
    enabled: enabled && permission === 'granted',
    toggleNotifications,
    notifyOnce,
  };
}
