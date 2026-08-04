import React, { useState } from 'react';

const FlashcardList = ({ flashcards }) => {
  const [flipped, setFlipped] = useState({});

  if (!flashcards || flashcards.length === 0) {
    return <p className="text-sm text-[var(--text-secondary)] italic">No flashcards generated</p>;
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
      {flashcards.map((fc, i) => (
        <button
          key={i}
          onClick={() => setFlipped(prev => ({ ...prev, [i]: !prev[i] }))}
          className="text-left min-h-[120px] p-4 rounded-2xl border border-[var(--glass-border)] bg-[var(--bg-secondary)]/50 hover:border-primary-500/40 transition-all"
        >
          {flipped[i] ? (
            <p className="text-sm text-green-400">
              <span className="font-semibold">Answer: </span>
              {fc.answer || fc.definition || ''}
            </p>
          ) : (
            <p className="text-sm font-medium text-primary-400">{fc.question || fc.term || `Card ${i + 1}`}</p>
          )}
          <p className="text-[10px] text-[var(--text-secondary)] mt-3">
            {flipped[i] ? 'Tap to flip back' : 'Tap to reveal answer'}
          </p>
        </button>
      ))}
    </div>
  );
};

export default FlashcardList;
