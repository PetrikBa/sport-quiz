import { calculateProgressRank } from './domain/progress.ts';
import type { CategoryPath, Level } from './domain/question.ts';
import { getCatalogLevel, resolvePopularItem } from './data/questionCatalog.ts';
import type { PopularItem } from './data/questionCatalog.ts';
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
  const manifest = game.catalogState.status === 'ready' ? game.catalogState.manifest : null;
  const catalogStatus = game.catalogState.status;
  const catalogError = game.catalogState.status === 'error' ? game.catalogState.message : null;

  return (
    <AppShell adsRemoved={game.stored.adsRemoved} rank={rank} onHome={home}>
      {game.view.screen === 'menu' && <MenuScreen
        hasSession={game.stored.hasSession}
        completedLevels={game.stored.progress.filter((entry) => entry.completed).length}
        manifest={manifest}
        catalogStatus={catalogStatus}
        catalogError={catalogError}
        onRetryManifest={game.retryManifest}
        onContinue={game.resumeSession}
        onSelectPath={game.showLevels}
        onStartPopular={(item: PopularItem) => {
          const key = resolvePopularItem(item);
          const path: CategoryPath = { category_l1: key.category_l1, category_l2: key.category_l2, category_l3: key.category_l3 };
          void game.startNewLevel(path, key.level);
        }}
        onLeaderboard={() => game.openLeaderboard({ screen: 'menu' })}
        onNoAds={() => game.openNoAds({ screen: 'menu' })}
        onSettings={() => game.openSettings({ screen: 'menu' })}
      />}

      {game.view.screen === 'levels' && (() => {
        const path = game.view.path;
        const sessionKey = game.stored.sessionKey;
        const resumableLevel = sessionKey &&
          sessionKey.category_l1 === path.category_l1 &&
          sessionKey.category_l2 === path.category_l2 &&
          sessionKey.category_l3 === path.category_l3
          ? sessionKey.level
          : null;
        return <LevelsScreen
          path={path}
          manifest={manifest}
          progress={game.stored.progress}
          unlockedLevels={game.getUnlockedLevels(path)}
          resumableLevel={resumableLevel}
          onBack={home}
          onStart={(level: Level) => { void game.startNewLevel(path, level); }}
          onResume={game.resumeSession}
        />;
      })()}

      {game.view.screen === 'loading' && <section className="screen-stack empty-screen"><div className="empty-card"><strong>{game.view.message}</strong><p>The selected level is being loaded.</p></div></section>}

      {game.view.screen === 'question' && <QuestionScreen
        game={game.view.game}
        remainingSeconds={game.remainingSeconds}
        onAnswer={game.chooseAnswer}
        onFiftyFifty={game.useLifeline}
        onLeave={home}
      />}

      {game.view.screen === 'feedback' && <FeedbackScreen game={game.view.game} onNext={game.nextAfterFeedback} onLeave={home} />}

      {game.view.screen === 'summary' && (() => {
        const summary = game.view.game;
        const path = game.view.path;
        const nextLevel = summary.level < 10 ? (summary.level + 1) as Level : null;
        const nextAvailable = manifest && nextLevel !== null && getCatalogLevel(manifest, { ...path, level: nextLevel })?.status === 'available';
        return <SummaryScreen
          game={summary}
          rank={rank}
          nextLevelAvailable={Boolean(nextAvailable)}
          onPlayAgain={() => { void game.startNewLevel(path, summary.level); }}
          onNextLevel={() => { if (nextLevel !== null) void game.startNewLevel(path, nextLevel); }}
          onLevels={() => game.showLevels(path)}
          onLeaderboard={() => game.openLeaderboard({ screen: 'summary', game: summary, path })}
        />;
      })()}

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
        <div className="empty-card"><span aria-hidden="true">{game.view.status === 'coming-soon' ? '…' : '!'}</span><p className="eyebrow">LEVEL {game.view.key.level}</p><h1>{game.view.status === 'coming-soon' ? 'Coming soon' : 'Unable to load level'}</h1><p>{game.view.message}</p><button className="primary-button full-button" onClick={game.returnFromEmpty}>Got it</button></div>
      </section>}
    </AppShell>
  );
}

export default App;
