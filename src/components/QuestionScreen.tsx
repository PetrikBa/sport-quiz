import type { QuestionState } from '../domain/gameTypes.ts';

interface QuestionScreenProps {
  game: QuestionState;
  remainingSeconds: number;
  onAnswer: (optionIndex: number) => void;
  onFiftyFifty: () => void;
  onLeave: () => void;
}

export function QuestionScreen({ game, remainingSeconds, onAnswer, onFiftyFifty, onLeave }: QuestionScreenProps) {
  const question = game.questions[game.questionIndex];
  const answerResult = game.answerResult;
  const progress = ((game.questionIndex + 1) / game.questions.length) * 100;
  const timerRatio = Math.min(1, remainingSeconds / (game.durationMs / 1_000));
  return (
    <div className="screen-stack game-stack">
      <div className="game-topline">
        <button className="icon-button" onClick={onLeave} aria-label="Save and leave game">×</button>
        <span className="game-overline">QUIZ {game.level}</span>
        <span className="question-counter">{game.questionIndex + 1}<i>/</i>10</span>
      </div>
      <div className="question-progress"><span style={{ width: `${progress}%` }} /></div>
      <div className={`timer-card ${remainingSeconds <= 5 ? 'timer-urgent' : ''}`}>
        <div className="timer-copy"><span className="eyebrow">TIME LEFT</span><strong>{String(remainingSeconds).padStart(2, '0')}<small>s</small></strong></div>
        <div className="timer-ring" style={{ ['--timer-progress' as string]: `${timerRatio * 100}%` }}><span>◷</span></div>
        <div className="timer-track"><span style={{ width: `${timerRatio * 100}%` }} /></div>
      </div>
      <section className="question-panel">
        <p className="eyebrow">QUESTION {String(game.questionIndex + 1).padStart(2, '0')}</p>
        <h1>{question.question}</h1>
      </section>
      <div className="answers-list">
        {question.options.map((option, index) => {
          const eliminated = game.eliminatedOptionIndexes.includes(index);
          const selected = answerResult?.selectedOptionIndex === index;
          const resultClass = answerResult && selected
            ? answerResult.outcome === 'correct' ? 'answer-correct' : 'answer-wrong'
            : '';
          return (
            <button key={`${question.id}-${index}`} className={`answer-button ${eliminated ? 'answer-eliminated' : ''} ${resultClass}`} disabled={eliminated || answerResult !== null} onClick={() => onAnswer(index)}>
              <span className="answer-letter">{String.fromCharCode(65 + index)}</span>
              <span>{option}</span>
              <span className="answer-arrow" aria-hidden="true">↗</span>
            </button>
          );
        })}
      </div>
      {answerResult && <div className={`inline-answer-result inline-result-${answerResult.outcome}`} role="status" aria-live="polite">
        <strong>{answerResult.outcome === 'correct' ? 'Correct!' : answerResult.outcome === 'timeout' ? "Time's up" : 'Incorrect'}</strong>
        {answerResult.outcome === 'correct' && <span>+{answerResult.pointsEarned} points</span>}
      </div>}
      <div className="lifeline-row">
        <button className={`lifeline-button ${game.fiftyFiftyUsed || answerResult ? 'lifeline-used' : ''}`} disabled={game.fiftyFiftyUsed || answerResult !== null} onClick={onFiftyFifty}>
          <span className="lifeline-symbol">½</span>
          <span><strong>50 : 50</strong><small>{game.fiftyFiftyUsed ? 'Used for this question' : 'Eliminate 2 incorrect answers'}</small></span>
          <span className="lifeline-count">{game.fiftyFiftyUsed ? '0' : '1'}×</span>
        </button>
      </div>
    </div>
  );
}
