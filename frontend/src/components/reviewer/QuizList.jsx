import React, { useState } from 'react';

const QuizList = ({ questions }) => {
  const [answers, setAnswers] = useState({});
  const [submitted, setSubmitted] = useState(false);

  if (!questions || questions.length === 0) {
    return <p className="text-sm text-[var(--text-secondary)] italic">No quiz questions generated</p>;
  }

  const answered = Object.keys(answers).length;
  const correct = questions.reduce((acc, q, i) => acc + (answers[i] === Number(q.answer) ? 1 : 0), 0);

  const select = (qi, oi) => setAnswers(prev => ({ ...prev, [qi]: oi }));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-[var(--text-secondary)]">{questions.length} multiple-choice questions</p>
        {submitted && (
          <span className="text-sm font-semibold text-green-400">Score: {correct}/{questions.length}</span>
        )}
      </div>

      {questions.map((q, qi) => (
        <div key={qi} className="p-4 rounded-2xl border border-[var(--glass-border)] bg-white/5">
          <p className="font-medium text-sm mb-2">{qi + 1}. {q.question}</p>

          {(q.options && q.options.length > 0) ? (
            <div className="space-y-1.5">
              {q.options.map((opt, oi) => {
                const selected = answers[qi] === oi;
                const isCorrect = Number(q.answer) === oi;
                let cls = 'bg-[var(--bg-secondary)]/60 hover:bg-primary-500/10 border-[var(--glass-border)] text-[var(--text-primary)]';
                if (submitted) {
                  if (isCorrect) cls = 'bg-green-500/15 border-green-400/50 text-green-300';
                  else if (selected) cls = 'bg-rose-500/15 border-rose-400/50 text-rose-300';
                } else if (selected) {
                  cls = 'bg-primary-500/15 border-primary-400/50 text-primary-300';
                }
                return (
                  <button
                    key={oi}
                    onClick={() => select(qi, oi)}
                    disabled={submitted}
                    className={`w-full text-left text-sm px-3 py-2 rounded-xl border transition-all ${cls}`}
                  >
                    <span className="font-semibold mr-2">{String.fromCharCode(65 + oi)}.</span>{opt}
                    {submitted && isCorrect && ' ✓'}
                    {submitted && selected && !isCorrect && ' ✗'}
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="text-sm text-green-400">
              <span className="font-semibold">Answer: </span>{q.answer}
            </p>
          )}

          {submitted && q.explanation && (
            <p className="text-xs text-[var(--text-secondary)] mt-2">{q.explanation}</p>
          )}
        </div>
      ))}

      <button
        onClick={() => setSubmitted(true)}
        disabled={submitted}
        className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#60C5FF] to-[#38BDF8] text-white text-sm font-semibold disabled:opacity-40 transition-all"
      >
        {submitted ? `Final Score: ${correct}/${questions.length}` : `Submit Quiz (${answered}/${questions.length} answered)`}
      </button>
    </div>
  );
};

export default QuizList;
