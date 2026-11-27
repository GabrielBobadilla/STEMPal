import { useEffect, useState } from 'react';

const STORAGE_KEY = 'stempal_settings';
const CHANGE_EVENT = 'stempal-settings-change';

export const DEFAULT_SETTINGS = {
  // Appearance
  theme: 'dark', // dark | light | system
  fontSize: 'medium', // small | medium | large
  reduceMotion: false,
  compactSidebar: true,

  // Profile
  displayName: '',
  profilePhoto: '',
  accountLabel: 'Student account',

  // AI and Gemini
  geminiApiKey: '',
  geminiModel: 'gemini-3.5-flash-lite',
  demoMode: false,

  // Study preferences
  dailyGoal: 60,
  pomodoroFocus: 25,
  pomodoroShortBreak: 5,
  pomodoroLongBreak: 15,
  pomodoroSound: true,
  defaultQuizType: 'mixed',
  defaultQuestionCount: 10,

  // Notifications
  studyReminders: true,
  streakReminders: true,
  bellAlerts: true,
  reminderTime: '20:00',

  // Meta
  version: '1.0.0',
};

const readStored = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
};

const emitChange = (settings) => {
  try {
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: settings }));
  } catch {
    /* CustomEvent is unsupported in very old browsers */
  }
};

const persist = (settings) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    /* localStorage may be unavailable */
  }
  applySettings(settings);
  emitChange(settings);
};

/* Defaults are merged on every load, so new keys never break old saved data. */
export const getSettings = () => ({ ...DEFAULT_SETTINGS, ...readStored() });

export const getSetting = (key) => getSettings()[key];

export const setSetting = (key, value) => {
  const next = { ...getSettings(), [key]: value };
  persist(next);
  return value;
};

export const setSettings = (values = {}) => {
  const next = { ...getSettings(), ...values };
  persist(next);
  return next;
};

export const resolveTheme = (theme) => {
  if (theme === 'system') {
    try {
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    } catch {
      return 'dark';
    }
  }
  return theme === 'light' ? 'light' : 'dark';
};

export const applySettings = (settings = getSettings()) => {
  if (typeof document === 'undefined') return;

  const root = document.documentElement;
  const resolved = resolveTheme(settings.theme);
  const systemReduced = (() => {
    try {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch {
      return false;
    }
  })();

  root.dataset.theme = resolved;
  root.dataset.fontSize = settings.fontSize || 'medium';
  root.dataset.reduceMotion = String(Boolean(settings.reduceMotion) || systemReduced);
};

const addMediaListener = (query, handler) => {
  try {
    query.addEventListener('change', handler);
    return () => query.removeEventListener('change', handler);
  } catch {
    query.addListener(handler);
    return () => query.removeListener(handler);
  }
};

export const subscribeSettings = (callback) => {
  window.addEventListener(CHANGE_EVENT, callback);

  const onSystemChange = () => {
    const settings = getSettings();
    applySettings(settings);
  };

  const removers = [];
  try {
    removers.push(addMediaListener(window.matchMedia('(prefers-color-scheme: dark)'), onSystemChange));
    removers.push(addMediaListener(window.matchMedia('(prefers-reduced-motion: reduce)'), onSystemChange));
  } catch {
    /* matchMedia may be unavailable */
  }

  return () => {
    window.removeEventListener(CHANGE_EVENT, callback);
    removers.forEach((remove) => remove());
  };
};

export const useSettings = () => {
  const [settings, setSettingsState] = useState(getSettings);

  useEffect(() => {
    const handler = (event) => setSettingsState(event?.detail || getSettings());
    window.addEventListener(CHANGE_EVENT, handler);
    return () => window.removeEventListener(CHANGE_EVENT, handler);
  }, []);

  return settings;
};

export const useSetting = (key) => {
  const settings = useSettings();
  return settings[key];
};

/* Single source of truth for the sidebar pill. */
export const getAiStatus = (settings = getSettings()) => {
  if (settings.demoMode) {
    return { key: 'demo', label: 'Demo mode', tone: 'warning' };
  }
  if (String(settings.geminiApiKey || '').trim()) {
    return { key: 'connected', label: 'Gemini AI connected', tone: 'success' };
  }
  return { key: 'not-configured', label: 'AI not configured', tone: 'muted' };
};

/* Compress uploads to a small JPEG data URL; raw files are capped at ~1 MB. */
export const compressImageToDataUrl = (file, maxDimension = 320, quality = 0.82) =>
  new Promise((resolve, reject) => {
    if (!file || !file.type || !file.type.startsWith('image/')) {
      reject(new Error('Please choose an image file.'));
      return;
    }
    if (file.size > 1024 * 1024) {
      reject(new Error('Please choose an image smaller than 1 MB.'));
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const image = new Image();

    image.onload = () => {
      try {
        const scale = Math.min(1, maxDimension / Math.max(image.width, image.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        const context = canvas.getContext('2d');
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(image, 0, 0, canvas.width, canvas.height);

        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        if (dataUrl.length > 1_400_000) dataUrl = canvas.toDataURL('image/jpeg', 0.65);
        resolve(dataUrl);
      } catch (error) {
        reject(error);
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };

    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('That image could not be read.'));
    };

    image.src = objectUrl;
  });

export const exportLocalData = () => {
  const data = { settings: getSettings(), local: {} };
  try {
    Object.keys(localStorage).forEach((key) => {
      if (key !== STORAGE_KEY) data.local[key] = localStorage.getItem(key);
    });
  } catch {
    /* ignore unavailable storage */
  }
  return data;
};

export const importLocalData = (payload) => {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('Invalid file format.');
  }

  const incoming = payload.settings && typeof payload.settings === 'object' ? payload.settings : payload;
  if (Array.isArray(incoming)) throw new Error('Invalid settings object.');

  const allowed = Object.keys(DEFAULT_SETTINGS);
  const clean = {};
  Object.entries(incoming).forEach(([key, value]) => {
    if (allowed.includes(key)) clean[key] = value;
  });
  if (!Object.keys(clean).length) throw new Error('No recognizable settings were found.');

  setSettings(clean);

  if (payload.local && typeof payload.local === 'object' && !Array.isArray(payload.local)) {
    Object.entries(payload.local).forEach(([key, value]) => {
      try {
        localStorage.setItem(key, String(value));
      } catch {
        /* ignore */
      }
    });
  }

  return getSettings();
};

export const resetLocalProgress = () => {
  const keys = ['quizHistory', 'quiz_history', 'progress', 'xp', 'streak', 'stempal_progress'];
  try {
    keys.forEach((key) => localStorage.removeItem(key));
    const raw = localStorage.getItem('user');
    if (raw) {
      const user = JSON.parse(raw);
      localStorage.setItem('user', JSON.stringify({ ...user, total_xp: 0, level: 'Beginner' }));
    }
  } catch {
    /* ignore */
  }
};

export const clearAllLocalData = () => {
  try {
    localStorage.clear();
  } catch {
    /* ignore */
  }
  applySettings(DEFAULT_SETTINGS);
  emitChange(DEFAULT_SETTINGS);
};
