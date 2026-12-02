import type { FeedbackState } from '../domain/gameTypes.ts';

interface FeedbackScreenProps {
  game: FeedbackState;
  onNext: () => void;
  onLeave: () => void;
}

export function FeedbackScreen({ game, onNext, onLeave }: FeedbackScreenProps) {
  const question = game.questions[game.questionIndex];
  const isCorrect = game.outcome === 'correct';
  const title = isCorrect ? 'Well done!' : game.outcome === 'timeout' ? "Time's up" : 'Not quite';
  return (
    <div className="screen-stack game-stack">
      <div className="game-topline"><button className="icon-button" onClick={onLeave} aria-label="Save and leave game">×</button><span className="game-overline">ANSWER REVIEW</span><span className="question-counter">{game.questionIndex + 1}<i>/</i>10</span></div>
      <section className={`feedback-hero ${isCorrect ? 'feedback-correct' : 'feedback-wrong'}`}>
        <span className="feedback-icon" aria-hidden="true">{isCorrect ? '✓' : game.outcome === 'timeout' ? '◷' : '×'}</span>
        <p className="eyebrow">{game.outcome === 'timeout' ? 'TIME RAN OUT' : isCorrect ? 'CORRECT ANSWER' : 'INCORRECT ANSWER'}</p>
        <h1>{title}</h1>
        <strong className="points-earned">+{game.pointsEarned} <small>bodov</small></strong>
      </section>
      <section className="feedback-answer">
        <p className="eyebrow">{question.question}</p>
        {question.options.map((option, index) => {
          const correct = index === question.correctIndex;
          const selected = index === game.selectedOptionIndex;
          return <div key={`${question.id}-${index}`} className={`feedback-option ${correct ? 'feedback-option-correct' : selected ? 'feedback-option-wrong' : ''}`}><span>{String.fromCharCode(65 + index)}</span>{option}{correct && <b>CORRECT</b>}</div>;
        })}
      </section>
      {question.explanation && <p className="explanation-note"><strong>Did you know?</strong> {question.explanation}</p>}
      <div className="feedback-footer"><div><span className="eyebrow">ROUND SCORE</span><strong>{game.score} <small>points</small></strong></div><button className="primary-button" onClick={onNext}>Continue <span aria-hidden="true">→</span></button></div>
    </div>
  );
}
