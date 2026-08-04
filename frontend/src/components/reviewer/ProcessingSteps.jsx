import React from 'react';

const steps = [
  { id: 'upload', label: 'Processing PDF...', icon: '📄' },
  { id: 'extract', label: 'AI Scanning Document...', icon: '🔍' },
  { id: 'generate', label: 'Generating Reviewer...', icon: '🧠' },
  { id: 'flashcards', label: 'Creating Flashcards...', icon: '🃏' },
  { id: 'quiz', label: 'Preparing Quiz...', icon: '📝' },
];

const ProcessingSteps = ({ current }) => {
  return (
    <div className="space-y-3">
      {steps.map((s, i) => {
        const isActive = current === i;
        const isDone = current > i;
        return (
          <div key={s.id} className="flex items-center gap-3">
            <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm transition-all ${
              isDone ? 'bg-green-500 text-white' : isActive ? 'bg-sky-500 text-white' : 'bg-[var(--bg-secondary)] text-[var(--text-secondary)]'
            }`}>
              {isDone ? '✓' : s.icon}
            </div>
            <p className={`text-sm font-medium ${isActive ? 'text-sky-400' : isDone ? 'text-green-400' : 'text-[var(--text-secondary)]'}`}>
              {s.label}
            </p>
            {isActive && <div className="w-4 h-4 border-2 border-sky-500 border-t-transparent rounded-full animate-spin" />}
          </div>
        );
      })}
    </div>
  );
};

export default ProcessingSteps;
