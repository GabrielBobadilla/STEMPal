import React, { useRef, useState } from 'react';
import { toast } from 'react-toastify';
import {
  Bell,
  Bot,
  Database,
  Download,
  Eye,
  EyeOff,
  HelpCircle,
  Palette,
  Play,
  RotateCcw,
  Trash2,
  Upload,
  UserRound,
  BookOpen,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { aiAPI, dataAPI } from '../services/api';
import {
  clearAllLocalData,
  compressImageToDataUrl,
  DEFAULT_SETTINGS,
  exportLocalData,
  getAiStatus,
  importLocalData,
  resetLocalProgress,
  setSetting,
  useSettings,
} from '../utils/settings';

const CATEGORIES = [
  { key: 'appearance', label: 'Appearance', icon: Palette, hint: 'Theme, text, motion, sidebar' },
  { key: 'profile', label: 'Profile', icon: UserRound, hint: 'Name, photo, account label' },
  { key: 'ai', label: 'AI and Gemini', icon: Bot, hint: 'Key, model, demo mode' },
  { key: 'study', label: 'Study Preferences', icon: BookOpen, hint: 'Goals, timers, quizzes' },
  { key: 'notifications', label: 'Notifications', icon: Bell, hint: 'Reminders and bell alerts' },
  { key: 'data', label: 'Data and Privacy', icon: Database, hint: 'Import, export, reset' },
  { key: 'help', label: 'Help and About', icon: HelpCircle, hint: 'Walkthrough and credits' },
];

const MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-flash-lite-latest',
  'gemini-3.1-flash-lite',
  'gemini-flash-latest',
];

const Switch = ({ checked, onChange, label, description, id }) => (
  <div className="settings-row">
    <div className="min-w-0">
      <label htmlFor={id} className="settings-row-label">{label}</label>
      {description && <p className="settings-row-desc">{description}</p>}
    </div>
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={Boolean(checked)}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`settings-switch ${checked ? 'is-on' : ''}`}
    >
      <span className="settings-switch-thumb" />
    </button>
  </div>
);

const Segmented = ({ label, value, options, onChange, id }) => (
  <div className="settings-field">
    <span id={id} className="settings-label">{label}</span>
    <div className="settings-segmented" role="radiogroup" aria-labelledby={id}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          tabIndex={value === option.value ? 0 : -1}
          onClick={() => onChange(option.value)}
          onKeyDown={(event) => {
            if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
            event.preventDefault();
            const current = options.findIndex((item) => item.value === value);
            const direction = event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 1;
            const next = options[(current + direction + options.length) % options.length];
            onChange(next.value);
          }}
          className={value === option.value ? 'is-active' : ''}
        >
          {option.label}
        </button>
      ))}
    </div>
  </div>
);

const NumberField = ({ label, value, min = 1, max = 240, onChange, id }) => (
  <div className="settings-field">
    <label htmlFor={id} className="settings-label">{label}</label>
    <input
      id={id}
      type="number"
      min={min}
      max={max}
      value={value}
      onChange={(event) => onChange(Math.min(max, Math.max(min, Number(event.target.value) || min)))}
      className="input-field settings-input"
    />
  </div>
);

const Settings = () => {
  const settings = useSettings();
  const { refreshProfile } = useAuth();
  const [category, setCategory] = useState('appearance');
  const [showKey, setShowKey] = useState(false);
  const [testState, setTestState] = useState({ loading: false, message: '' });
  const [resetOpen, setResetOpen] = useState(false);
  const [resetText, setResetText] = useState('');
  const [busy, setBusy] = useState(false);
  const photoRef = useRef(null);
  const importRef = useRef(null);

  const aiStatus = getAiStatus(settings);
  const initials = (settings.displayName || 'Student').charAt(0).toUpperCase();

  const update = (key, value) => {
    setSetting(key, value);
    toast.success('Saved', { toastId: 'stempal-settings-saved', autoClose: 1200 });
  };

  const handlePhoto = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file);
      update('profilePhoto', dataUrl);
    } catch (error) {
      toast.error(error.message || 'Could not upload that photo.');
    } finally {
      event.target.value = '';
    }
  };

  const handleTest = async () => {
    setTestState({ loading: true, message: '' });
    try {
      const { data } = await aiAPI.testConnection();
      const message = data?.message || (data?.connected ? 'Connection successful.' : 'Connection failed.');
      setTestState({ loading: false, message });
      if (data?.connected) toast.success(message);
      else toast.warn(message);
    } catch (error) {
      const message = error?.response?.data?.message || error?.message || 'Connection failed.';
      setTestState({ loading: false, message });
      toast.error(message);
    }
  };

  const downloadJson = (payload, filename) => {
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleExport = async () => {
    setBusy(true);
    try {
      const response = await dataAPI.export();
      downloadJson({ settings, server: response.data }, `stempal-data-${new Date().toISOString().slice(0, 10)}.json`);
      toast.success('Export downloaded');
    } catch {
      downloadJson(exportLocalData(), `stempal-data-${new Date().toISOString().slice(0, 10)}.json`);
      toast.info('Exported local data (server export unavailable)');
    } finally {
      setBusy(false);
    }
  };

  const handleImport = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const payload = JSON.parse(await file.text());
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
        throw new Error('That file is not a valid STEMPal export.');
      }
      const confirmed = window.confirm('Import this file? Current settings will be replaced.');
      if (!confirmed) return;
      importLocalData(payload);
      toast.success('Data imported');
    } catch (error) {
      toast.error(error?.message || 'Could not import that file.');
    } finally {
      event.target.value = '';
    }
  };

  const handleResetProgress = async () => {
    if (resetText !== 'RESET') return;
    setBusy(true);
    try {
      await dataAPI.resetProgress().catch(() => {});
      resetLocalProgress();
      await refreshProfile?.();
      setResetOpen(false);
      setResetText('');
      toast.success('Progress reset');
    } catch {
      toast.error('Could not reset progress.');
    } finally {
      setBusy(false);
    }
  };

  const handleClear = () => {
    const confirmed = window.confirm('Clear all local data in this browser? This cannot be undone.');
    if (!confirmed) return;
    clearAllLocalData();
    toast.success('Local data cleared');
  };

  const handleReplay = () => {
    window.dispatchEvent(new Event('stempal-replay-tour'));
    toast.info('Walkthrough restarted');
  };

  const panel = {
    appearance: (
      <div className="settings-stack">
        <Segmented
          id="settings-theme-label"
          label="Theme"
          value={settings.theme}
          onChange={(value) => update('theme', value)}
          options={[
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
            { value: 'system', label: 'System' },
          ]}
        />
        <p className="settings-hint">System follows your device&apos;s prefers-color-scheme setting.</p>

        <Segmented
          id="settings-font-label"
          label="Font size"
          value={settings.fontSize}
          onChange={(value) => update('fontSize', value)}
          options={[
            { value: 'small', label: 'Small' },
            { value: 'medium', label: 'Medium' },
            { value: 'large', label: 'Large' },
          ]}
        />

        <Switch
          id="settings-reduce-motion"
          label="Reduce motion"
          description="Also follows your system reduce-motion preference by default."
          checked={settings.reduceMotion}
          onChange={(value) => update('reduceMotion', value)}
        />

        <Switch
          id="settings-compact-sidebar"
          label="Compact sidebar"
          description="Start with the sidebar collapsed to its icon rail."
          checked={settings.compactSidebar}
          onChange={(value) => update('compactSidebar', value)}
        />
      </div>
    ),

    profile: (
      <div className="settings-stack">
        <div className="settings-field">
          <label htmlFor="settings-display-name" className="settings-label">Display name</label>
          <input
            id="settings-display-name"
            className="input-field settings-input"
            value={settings.displayName}
            placeholder="Use my account name"
            onChange={(event) => update('displayName', event.target.value)}
          />
          <p className="settings-hint">Used in the dashboard greeting and sidebar user card.</p>
        </div>

        <div className="settings-field">
          <label htmlFor="settings-account-label" className="settings-label">Account label</label>
          <input
            id="settings-account-label"
            className="input-field settings-input"
            value={settings.accountLabel}
            onChange={(event) => update('accountLabel', event.target.value)}
          />
        </div>

        <div className="settings-photo-row">
          <span className="settings-avatar" aria-hidden="true">
            {settings.profilePhoto ? (
              <img src={settings.profilePhoto} alt="" />
            ) : initials}
          </span>
          <div className="min-w-0 flex-1">
            <p className="settings-row-label">Profile photo</p>
            <p className="settings-row-desc">JPG, PNG, or WebP up to 1 MB. Stored as a compressed data URL.</p>
            <input ref={photoRef} id="settings-photo-input" type="file" accept="image/*" onChange={handlePhoto} className="hidden" />
            <div className="settings-inline-actions">
              <label htmlFor="settings-photo-input" className="settings-mini-btn">
                <Upload size={14} /> Upload
              </label>
              <button type="button" className="settings-mini-btn" onClick={() => update('profilePhoto', '')} disabled={!settings.profilePhoto}>
                <Trash2 size={14} /> Remove
              </button>
            </div>
          </div>
        </div>
      </div>
    ),

    ai: (
      <div className="settings-stack">
        <div className="settings-status-row">
          <span className={`settings-status settings-status--${aiStatus.tone}`}>
            <span className="settings-status-dot" /> {aiStatus.label}
          </span>
          <span className="settings-hint">The sidebar pill uses this same status.</span>
        </div>

        <div className="settings-field">
          <label htmlFor="settings-api-key" className="settings-label">Gemini API key</label>
          <div className="settings-input-wrap">
            <input
              id="settings-api-key"
              type={showKey ? 'text' : 'password'}
              autoComplete="off"
              className="input-field settings-input settings-input--with-button"
              value={settings.geminiApiKey}
              placeholder="AIza..."
              onChange={(event) => update('geminiApiKey', event.target.value)}
            />
            <button
              type="button"
              className="settings-input-button"
              onClick={() => setShowKey((value) => !value)}
              aria-label={showKey ? 'Hide API key' : 'Show API key'}
            >
              {showKey ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </div>

        <div className="settings-field">
          <label htmlFor="settings-model" className="settings-label">Model</label>
          <select
            id="settings-model"
            className="input-field settings-input"
            value={settings.geminiModel}
            onChange={(event) => update('geminiModel', event.target.value)}
          >
            {[...new Set([settings.geminiModel, ...MODELS])].map((model) => (
              <option key={model} value={model}>{model}</option>
            ))}
          </select>
        </div>

        <Switch
          id="settings-demo-mode"
          label="Demo mode"
          description="Use the app without an API key. AI generation is disabled; quizzes use built-in fallback banks."
          checked={settings.demoMode}
          onChange={(value) => update('demoMode', value)}
        />

        <div className="settings-inline-actions">
          <button type="button" className="btn-secondary settings-action" onClick={handleTest} disabled={testState.loading}>
            {testState.loading ? 'Testing…' : 'Test connection'}
          </button>
          {testState.message && <span className="settings-hint">{testState.message}</span>}
        </div>
      </div>
    ),

    study: (
      <div className="settings-stack settings-grid">
        <NumberField id="settings-daily-goal" label="Daily study goal (minutes)" value={settings.dailyGoal} min={5} max={600} onChange={(value) => update('dailyGoal', value)} />
        <NumberField id="settings-focus" label="Pomodoro focus (minutes)" value={settings.pomodoroFocus} min={1} max={120} onChange={(value) => update('pomodoroFocus', value)} />
        <NumberField id="settings-short-break" label="Short break (minutes)" value={settings.pomodoroShortBreak} min={1} max={60} onChange={(value) => update('pomodoroShortBreak', value)} />
        <NumberField id="settings-long-break" label="Long break (minutes)" value={settings.pomodoroLongBreak} min={1} max={120} onChange={(value) => update('pomodoroLongBreak', value)} />

        <div className="settings-field">
          <label htmlFor="settings-quiz-type" className="settings-label">Default quiz type</label>
          <select
            id="settings-quiz-type"
            className="input-field settings-input"
            value={settings.defaultQuizType}
            onChange={(event) => update('defaultQuizType', event.target.value)}
          >
            <option value="mixed">Mixed</option>
            <option value="multiple_choice">Multiple Choice</option>
            <option value="true_false">True / False</option>
            <option value="identification">Identification</option>
          </select>
        </div>

        <NumberField id="settings-question-count" label="Number of questions" value={settings.defaultQuestionCount} min={1} max={50} onChange={(value) => update('defaultQuestionCount', value)} />

        <div className="settings-grid-full">
          <Switch
            id="settings-pomodoro-sound"
            label="Pomodoro sound"
            description="Play a short chime when a focus or break phase ends."
            checked={settings.pomodoroSound}
            onChange={(value) => update('pomodoroSound', value)}
          />
        </div>
      </div>
    ),

    notifications: (
      <div className="settings-stack">
        <Switch id="settings-study-reminders" label="Study reminders" description="Remind me to start a study session." checked={settings.studyReminders} onChange={(value) => update('studyReminders', value)} />
        <Switch id="settings-streak-reminders" label="Streak reminders" description="Remind me before my streak expires." checked={settings.streakReminders} onChange={(value) => update('streakReminders', value)} />
        <Switch id="settings-bell-alerts" label="In-app bell alerts" description="Show notifications in the header bell." checked={settings.bellAlerts} onChange={(value) => update('bellAlerts', value)} />
        <div className="settings-field">
          <label htmlFor="settings-reminder-time" className="settings-label">Reminder time</label>
          <input
            id="settings-reminder-time"
            type="time"
            className="input-field settings-input"
            value={settings.reminderTime}
            onChange={(event) => update('reminderTime', event.target.value)}
          />
        </div>
      </div>
    ),

    data: (
      <div className="settings-stack">
        <div className="settings-row">
          <div>
            <p className="settings-row-label">Export all data</p>
            <p className="settings-row-desc">Download progress, XP, streaks, flashcards, and settings as JSON.</p>
          </div>
          <button type="button" className="btn-secondary settings-action" onClick={handleExport} disabled={busy}>
            <Download size={15} /> Export
          </button>
        </div>

        <div className="settings-row">
          <div>
            <p className="settings-row-label">Import data</p>
            <p className="settings-row-desc">Restore a STEMPal JSON export. Requires confirmation.</p>
          </div>
          <div>
            <input ref={importRef} type="file" accept="application/json,.json" onChange={handleImport} className="hidden" />
            <button type="button" className="btn-secondary settings-action" onClick={() => importRef.current?.click()}>
              <Upload size={15} /> Import
            </button>
          </div>
        </div>

        <div className="settings-row">
          <div>
            <p className="settings-row-label">Reset progress</p>
            <p className="settings-row-desc">Clear XP, streak, and quiz history. Type RESET to confirm.</p>
          </div>
          <button type="button" className="settings-danger" onClick={() => { setResetOpen(true); setResetText(''); }}>
            <RotateCcw size={15} /> Reset progress
          </button>
        </div>

        <div className="settings-row">
          <div>
            <p className="settings-row-label">Clear all local data</p>
            <p className="settings-row-desc">Remove every key stored by STEMPal in this browser.</p>
          </div>
          <button type="button" className="settings-danger" onClick={handleClear}>
            <Trash2 size={15} /> Clear data
          </button>
        </div>

        <p className="settings-note">Your settings and uploaded photo are stored locally in this browser. Server-backed progress is included in exports when available.</p>
      </div>
    ),

    help: (
      <div className="settings-stack">
        <div className="settings-row">
          <div>
            <p className="settings-row-label">Replay walkthrough</p>
            <p className="settings-row-desc">See the guided tour of the sidebar and header again.</p>
          </div>
          <button type="button" className="btn-secondary settings-action" onClick={handleReplay}>
            <Play size={15} /> Replay
          </button>
        </div>
        <div className="settings-about">
          <p className="settings-row-label">STEMPal v{DEFAULT_SETTINGS.version}</p>
          <p className="settings-row-desc">An AI-powered study workspace for STEM students: reviewers, flashcards, quizzes, crosswords, and focus tools in one place.</p>
          <p className="settings-hint">Built with React and plain CSS. Credits: the STEMPal learning community and Gemini AI.</p>
        </div>
      </div>
    ),
  };

  return (
    <div className="settings-page max-w-6xl mx-auto space-y-6">
      <div>
        <h1 className="page-title">Settings</h1>
        <p className="page-subtitle">Manage how STEMPal looks, works, and stores your data. Changes save instantly.</p>
      </div>

      <div className="settings-layout">
        <div className="settings-tabs" role="tablist" aria-label="Settings categories">
          {CATEGORIES.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={category === item.key}
                onClick={() => setCategory(item.key)}
                className={`settings-tab ${category === item.key ? 'is-active' : ''}`}
              >
                <Icon size={17} />
                <span className="min-w-0">
                  <span className="block truncate">{item.label}</span>
                  <span className="settings-tab-hint">{item.hint}</span>
                </span>
              </button>
            );
          })}
        </div>

        <section className="glass-card settings-panel" role="tabpanel" aria-label={CATEGORIES.find((item) => item.key === category)?.label}>
          <div className="settings-panel-head">
            <h2>{CATEGORIES.find((item) => item.key === category)?.label}</h2>
            <span className="settings-saved"><span /> Saved automatically</span>
          </div>
          {panel[category]}
        </section>
      </div>

      {resetOpen && (
        <div className="settings-modal-backdrop" role="presentation" onClick={() => setResetOpen(false)}>
          <div
            className="glass-modal settings-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="settings-reset-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h3 id="settings-reset-title">Reset progress</h3>
            <p className="settings-row-desc">This clears XP, streak, and quiz history. Type <strong>RESET</strong> to confirm.</p>
            <label htmlFor="settings-reset-input" className="settings-label">Confirmation</label>
            <input
              id="settings-reset-input"
              className="input-field settings-input"
              value={resetText}
              onChange={(event) => setResetText(event.target.value)}
              placeholder="RESET"
              autoFocus
            />
            <div className="settings-inline-actions settings-modal-actions">
              <button type="button" className="btn-secondary settings-action" onClick={() => setResetOpen(false)}>Cancel</button>
              <button type="button" className="settings-danger" onClick={handleResetProgress} disabled={resetText !== 'RESET' || busy}>
                <Trash2 size={15} /> Reset progress
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Settings;
