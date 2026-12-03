import { calculateProgressRank } from './domain/progress.ts';
import type { Level } from './domain/question.ts';
import { AppShell } from './components/AppShell.tsx';
import { FeedbackScreen } from './components/FeedbackScreen.tsx';
import { LeaderboardScreen } from './components/LeaderboardScreen.tsx';
import { LevelsScreen } from './components/LevelsScreen.tsx';
import { MenuScreen } from './components/MenuScreen.tsx';
import { NoAdsScreen } from './components/NoAdsScreen.tsx';
import { QuestionScreen } from './components/QuestionScreen.tsx';
import { SummaryScreen } from './components/SummaryScreen.tsx';
import { SettingsScreen } from './components/SettingsScreen.tsx';
import { useGameController } from './hooks/useGameController.ts';
import './App.css';

function App() {
  const game = useGameController();
  const rank = calculateProgressRank(game.stored.progress);
  const home = () => game.leaveGame();

  return (
    <AppShell adsRemoved={game.stored.adsRemoved} rank={rank} onHome={home}>
      {game.view.screen === 'menu' && <MenuScreen
        hasSession={game.stored.session !== null}
        completedLevels={game.stored.progress.filter((entry) => entry.completed).length}
        onContinue={game.resumeSession}
        onSelectSubcategory={game.showLevels}
        onLeaderboard={() => game.openLeaderboard({ screen: 'menu' })}
        onNoAds={() => game.openNoAds({ screen: 'menu' })}
        onSettings={() => game.openSettings({ screen: 'menu' })}
      />}

      {game.view.screen === 'levels' && <LevelsScreen
        subcategory={game.view.subcategory}
        progress={game.stored.progress}
        unlockedLevels={game.getUnlockedLevels(game.view.category, game.view.subcategory)}
        resumableLevel={game.stored.session && game.stored.session.questions[0]?.category === game.view.category && game.stored.session.questions[0]?.subcategory === game.view.subcategory ? game.stored.session.level : null}
        onBack={home}
        onStart={(level) => game.startNewLevel(game.view.screen === 'levels' ? game.view.category : 'football', game.view.screen === 'levels' ? game.view.subcategory : 'current', level)}
        onResume={game.resumeSession}
      />}

      {game.view.screen === 'question' && <QuestionScreen
        game={game.view.game}
        remainingSeconds={game.remainingSeconds}
        onAnswer={game.chooseAnswer}
        onFiftyFifty={game.useLifeline}
        onLeave={home}
      />}

      {game.view.screen === 'feedback' && <FeedbackScreen game={game.view.game} onNext={game.nextAfterFeedback} onLeave={home} />}

      {game.view.screen === 'summary' && <SummaryScreen
        game={game.view.game}
        rank={rank}
        onPlayAgain={() => {
          if (game.view.screen !== 'summary') return;
          const question = game.view.game.questions[0];
          game.startNewLevel(question.category, question.subcategory, game.view.game.level);
        }}
        onNextLevel={() => {
          if (game.view.screen !== 'summary') return;
          const nextLevel = (game.view.game.level + 1) as Level;
          const question = game.view.game.questions[0];
          game.startNewLevel(question.category, question.subcategory, nextLevel);
        }}
        onLevels={() => {
          if (game.view.screen === 'summary') game.showLevels(game.view.game.questions[0].subcategory);
        }}
        onLeaderboard={() => {
          if (game.view.screen === 'summary') game.openLeaderboard(game.view);
        }}
      />}

      {game.view.screen === 'leaderboard' && <LeaderboardScreen
        entries={game.stored.leaderboard}
        onBack={() => {
          if (game.view.screen === 'leaderboard') game.closeOverlay(game.view.returnTo);
        }}
      />}

      {game.view.screen === 'shop_no_ads' && <NoAdsScreen
        adsRemoved={game.stored.adsRemoved}
        onBack={() => {
          if (game.view.screen === 'shop_no_ads') game.closeOverlay(game.view.returnTo);
        }}
        onSetAdsRemoved={game.setAdsRemoved}
      />}

      {game.view.screen === 'settings' && <SettingsScreen
        hapticsEnabled={game.stored.hapticsEnabled}
        onBack={() => game.closeOverlay(game.view.screen === 'settings' ? game.view.returnTo : { screen: 'menu' })}
        onSetHapticsEnabled={game.setHapticsEnabled}
      />}

      {game.view.screen === 'empty' && <section className="screen-stack empty-screen">
        <button className="back-link" onClick={game.returnFromEmpty}><span aria-hidden="true">←</span> Back</button>
        <div className="empty-card"><span aria-hidden="true">!</span><p className="eyebrow">LEVEL {game.view.level}</p><h1>Not enough questions</h1><p>This level has {game.view.available} of the 10 valid questions required. The game cannot start yet.</p><button className="primary-button full-button" onClick={game.returnFromEmpty}>Got it</button></div>
      </section>}
    </AppShell>
  );
}

export default App;
