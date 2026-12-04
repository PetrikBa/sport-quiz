import { useCallback, useEffect, useRef, useState } from 'react';
import { getCatalogTier, getTierProgressRules, QuestionCatalog } from '../data/questionCatalog.ts';
import type { ManifestLoadResult, QuestionCatalogManifest } from '../data/questionCatalog.ts';
import { advanceAfterFeedback, activateFiftyFifty, expireQuestion, startLevel, submitAnswer } from '../domain/game.ts';
import type { FeedbackState, GameState, QuestionState, SummaryDisplayState, SummaryState } from '../domain/gameTypes.ts';
import type { CanonicalLevelKey, CategoryPath, Level } from '../domain/question.ts';
import type { PersistedGameData } from '../domain/persistenceTypes.ts';
import { getUnlockedQuizzes } from '../domain/progress.ts';
import { createBrowserStorageAdapter } from '../storage/storageAdapter.ts';
import { GameRepository } from '../storage/gameRepository.ts';
import { createHapticsAdapter } from '../services/haptics.ts';

interface MenuView { screen: 'menu' }
interface LevelsView { screen: 'levels'; path: CategoryPath }
interface QuestionView { screen: 'question'; game: QuestionState }
interface FeedbackView { screen: 'feedback'; game: FeedbackState }
interface SummaryView { screen: 'summary'; game: SummaryDisplayState; path: CategoryPath }
interface LoadingView { screen: 'loading'; returnTo: LevelsView; message: string }
interface EmptyView {
  screen: 'empty';
  key: CanonicalLevelKey;
  status: 'coming-soon' | 'locked' | 'error';
  message: string;
  returnTo: LevelsView;
}
type ReturnableView = MenuView | SummaryView;
interface LeaderboardView { screen: 'leaderboard'; returnTo: ReturnableView }
interface NoAdsView { screen: 'shop_no_ads'; returnTo: ReturnableView }
interface SettingsView { screen: 'settings'; returnTo: ReturnableView }

export type AppView =
  | MenuView
  | LevelsView
  | QuestionView
  | FeedbackView
  | SummaryView
  | LoadingView
  | EmptyView
  | LeaderboardView
  | NoAdsView
  | SettingsView;

export type CatalogState =
  | { status: 'loading' }
  | { status: 'ready'; manifest: QuestionCatalogManifest; source: 'network' | 'cache' }
  | { status: 'error'; message: string };

export interface ControllerStoredState extends Omit<PersistedGameData, 'session'> {
  hasSession: boolean;
  sessionKey: CanonicalLevelKey | null;
}

function toControllerState(data: PersistedGameData): ControllerStoredState {
  const firstQuestion = data.session?.questions[0];
  return {
    schemaVersion: data.schemaVersion,
    progress: data.progress,
    leaderboard: data.leaderboard,
    adsRemoved: data.adsRemoved,
    hapticsEnabled: data.hapticsEnabled,
    hasSession: data.session !== null,
    sessionKey: firstQuestion ? {
      category_l1: firstQuestion.category_l1,
      category_l2: firstQuestion.category_l2,
      category_l3: firstQuestion.category_l3,
      level: firstQuestion.level,
    } : null,
  };
}

function viewForGame(game: GameState): AppView {
  switch (game.status) {
    case 'question': return { screen: 'question', game };
    case 'feedback': return { screen: 'feedback', game };
    case 'summary': {
      const firstQuestion = game.questions[0];
      return {
        screen: 'summary',
        game: summaryDisplayState(game),
        path: {
          category_l1: firstQuestion.category_l1,
          category_l2: firstQuestion.category_l2,
          category_l3: firstQuestion.category_l3,
        },
      };
    }
  }
}

function summaryDisplayState(game: SummaryState): SummaryDisplayState {
  return {
    level: game.level,
    score: game.score,
    correctCount: game.correctCount,
    passed: game.passed,
    nextLevelUnlocked: game.nextLevelUnlocked,
    rank: game.rank,
  };
}

export function useGameController() {
  const [repository] = useState(() => new GameRepository(createBrowserStorageAdapter()));
  const [catalog] = useState(() => new QuestionCatalog());
  const [haptics] = useState(() => createHapticsAdapter(() => repository.getHapticsEnabled()));
  const [view, setView] = useState<AppView>(() => ({ screen: 'menu' }));
  const [stored, setStored] = useState(() => toControllerState(repository.load()));
  const [catalogState, setCatalogState] = useState<CatalogState>({ status: 'loading' });
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [manifestRetry, setManifestRetry] = useState(0);
  const actionLock = useRef(false);
  const startRequest = useRef(0);
  const actedQuestion = useRef<string | null>(null);
  const lifelineQuestion = useRef<string | null>(null);

  const refreshStored = useCallback(() => setStored(toControllerState(repository.load())), [repository]);

  const beginAction = useCallback((): boolean => {
    if (actionLock.current) return false;
    actionLock.current = true;
    return true;
  }, []);

  const endAction = useCallback(() => {
    actionLock.current = false;
  }, []);

  const retryManifest = useCallback(() => {
    setCatalogState({ status: 'loading' });
    setManifestRetry((attempt) => attempt + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void catalog.loadManifest().then((result: ManifestLoadResult) => {
      if (cancelled) return;
      if (result.status === 'success') setCatalogState({ status: 'ready', manifest: result.manifest, source: result.source });
      else setCatalogState({ status: 'error', message: result.reason });
    });
    return () => { cancelled = true; };
  }, [catalog, manifestRetry]);

  const showLevels = useCallback((path: CategoryPath) => {
    startRequest.current += 1;
    catalog.releaseActiveDataset();
    setView({ screen: 'levels', path: { ...path } });
  }, [catalog]);

  const startNewLevel = useCallback(async (path: CategoryPath, level: Level) => {
    if (startRequest.current !== 0 && view.screen === 'loading') return;
    if (!beginAction()) return;
    const requestId = startRequest.current + 1;
    startRequest.current = requestId;
    const key: CanonicalLevelKey = { ...path, level };
    const levelsView: LevelsView = { screen: 'levels', path: { ...path } };
    const manifest = catalogState.status === 'ready' ? catalogState.manifest : null;
    const tier = manifest ? getCatalogTier(manifest, path) : undefined;
    const tierRules = manifest ? getTierProgressRules(manifest) : [];
    const tierRule = tierRules.find((candidate) => candidate.tierId === tier?.tierId && candidate.category_l1 === path.category_l1);
    const progress = repository.load().progress;
    const availableQuizzes = tier
      ? ([1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as Level[]).filter((quiz) => tier.quizzes[quiz].status === 'available')
      : [];
    const unlockedQuizzes = tierRule
      ? getUnlockedQuizzes(tierRule, tierRules, progress, availableQuizzes)
      : [];
    if (!tierRule || !unlockedQuizzes.includes(level)) {
      catalog.releaseActiveDataset();
      setView({
        screen: 'empty', key, status: tierRule ? 'locked' : 'error',
        message: tierRule ? 'Complete the required quizzes in the preceding tier to unlock this quiz.' : 'This tier is not in the content manifest.',
        returnTo: levelsView,
      });
      return;
    }
    catalog.releaseActiveDataset();
    setView({ screen: 'loading', returnTo: levelsView, message: 'Loading level…' });

    const result = await catalog.loadLevel(key);
    if (startRequest.current !== requestId) {
      catalog.releaseActiveDataset();
      return;
    }
    if (result.status !== 'success') {
      catalog.releaseActiveDataset();
      setView({
        screen: 'empty', key,
        status: result.status === 'coming-soon' ? 'coming-soon' : 'error',
        message: result.status === 'coming-soon' ? 'This level is coming soon.' : result.reason,
        returnTo: levelsView,
      });
      return;
    }

    const completedLevels = progress
      .filter((entry) => entry.category_l1 === path.category_l1 &&
        entry.category_l2 === path.category_l2 && entry.category_l3 === path.category_l3 && entry.completed)
      .map((entry) => entry.level);
    const started = startLevel(result.questions, level, Date.now(), completedLevels);
    catalog.releaseActiveDataset();
    if (started.status === 'error') {
      setView({ screen: 'empty', key, status: 'error', message: `Could not start this level (${started.reason}).`, returnTo: levelsView });
      return;
    }

    repository.recordAttempt(key);
    repository.saveSession(started.state);
    actedQuestion.current = null;
    lifelineQuestion.current = null;
    setRemainingSeconds(Math.ceil(started.state.durationMs / 1_000));
    setView({ screen: 'question', game: started.state });
    void haptics.levelStarted();
    refreshStored();
  }, [beginAction, catalog, catalogState, haptics, refreshStored, repository, view.screen]);

  const resumeSession = useCallback(() => {
    if (!beginAction()) return;
    const game = repository.loadSession(Date.now());
    if (!game) {
      refreshStored();
      endAction();
      return;
    }
    catalog.releaseActiveDataset();
    if (game.status !== 'summary') repository.saveSession(game);
    actedQuestion.current = null;
    lifelineQuestion.current = null;
    if (game.status === 'question') setRemainingSeconds(Math.max(0, Math.ceil((game.deadline - Date.now()) / 1_000)));
    setView(viewForGame(game));
    refreshStored();
  }, [beginAction, catalog, endAction, refreshStored, repository]);

  const leaveGame = useCallback(() => {
    startRequest.current += 1;
    if (view.screen === 'question' || view.screen === 'feedback') repository.saveSession(view.game);
    catalog.releaseActiveDataset();
    setView({ screen: 'menu' });
    refreshStored();
  }, [catalog, refreshStored, repository, view]);

  const chooseAnswer = useCallback((optionIndex: number) => {
    if (view.screen !== 'question') return;
    const key = `${view.game.questions[0]?.id ?? 'round'}:${view.game.questionIndex}:${view.game.questionStartedAt}`;
    if (actedQuestion.current === key || !beginAction()) return;
    actedQuestion.current = key;
    const next = submitAnswer(view.game, optionIndex, Date.now());
    if (next.status === 'feedback') {
      repository.saveSession(next);
      setView({ screen: 'feedback', game: next });
      if (next.outcome === 'correct') void haptics.correctAnswer();
      else void haptics.incorrectAnswer();
      refreshStored();
    } else {
      actedQuestion.current = null;
      endAction();
    }
  }, [beginAction, endAction, haptics, refreshStored, repository, view]);

  const useLifeline = useCallback(() => {
    if (view.screen !== 'question') return;
    const key = `${view.game.questions[0]?.id ?? 'round'}:${view.game.questionIndex}:${view.game.questionStartedAt}`;
    if (lifelineQuestion.current === key || !beginAction()) return;
    const next = activateFiftyFifty(view.game);
    if (next.status === 'question' && next.fiftyFiftyUsed) {
      lifelineQuestion.current = key;
      repository.saveSession(next);
      setRemainingSeconds(Math.ceil(next.durationMs / 1_000));
      setView({ screen: 'question', game: next });
      refreshStored();
    } else endAction();
  }, [beginAction, endAction, refreshStored, repository, view]);

  const nextAfterFeedback = useCallback(() => {
    if (view.screen !== 'feedback' || !beginAction()) return;
    const next = advanceAfterFeedback(view.game, Date.now());
    if (next.status === 'summary') {
      const question = next.questions[0];
      repository.recordLevelResult({
        category_l1: question.category_l1,
        category_l2: question.category_l2,
        category_l3: question.category_l3,
        level: next.level,
        score: next.score,
        correctCount: next.correctCount,
      }, Date.now());
      void haptics.levelCompleted(next.passed);
      setView({
        screen: 'summary',
        game: summaryDisplayState(next),
        path: {
          category_l1: question.category_l1,
          category_l2: question.category_l2,
          category_l3: question.category_l3,
        },
      });
      catalog.releaseActiveDataset();
    } else if (next.status === 'question') {
      repository.saveSession(next);
      setView({ screen: 'question', game: next });
      actedQuestion.current = null;
      lifelineQuestion.current = null;
    } else {
      endAction();
      return;
    }
    refreshStored();
  }, [beginAction, catalog, endAction, haptics, refreshStored, repository, view]);

  const openLeaderboard = useCallback((returnTo: ReturnableView) => setView({ screen: 'leaderboard', returnTo }), []);
  const openNoAds = useCallback((returnTo: ReturnableView) => setView({ screen: 'shop_no_ads', returnTo }), []);
  const openSettings = useCallback((returnTo: ReturnableView) => setView({ screen: 'settings', returnTo }), []);
  const closeOverlay = useCallback((returnTo: ReturnableView) => setView(returnTo), []);

  const returnFromEmpty = useCallback(() => {
    if (view.screen === 'empty') {
      catalog.releaseActiveDataset();
      setView(view.returnTo);
    }
  }, [catalog, view]);

  const setAdsRemoved = useCallback((value: boolean) => {
    repository.setAdsRemoved(value);
    refreshStored();
  }, [refreshStored, repository]);

  const setHapticsEnabled = useCallback((value: boolean) => {
    repository.setHapticsEnabled(value);
    refreshStored();
  }, [refreshStored, repository]);

  const getUnlockedQuizzesForPath = useCallback((path: CategoryPath): Level[] => {
    if (catalogState.status !== 'ready') return [];
    const tier = getCatalogTier(catalogState.manifest, path);
    if (!tier) return [];
    const rules = getTierProgressRules(catalogState.manifest);
    const rule = rules.find((candidate) => candidate.tierId === tier.tierId && candidate.category_l1 === tier.category_l1);
    if (!rule) return [];
    const available = ([1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as Level[])
      .filter((quiz) => tier.quizzes[quiz].status === 'available');
    return getUnlockedQuizzes(rule, rules, stored.progress, available);
  }, [catalogState, stored.progress]);

  useEffect(() => {
    actionLock.current = false;
  }, [view]);

  useEffect(() => {
    if (view.screen !== 'question') return;
    const game = view.game;
    const key = `${game.questions[0]?.id ?? 'round'}:${game.questionIndex}:${game.questionStartedAt}`;
    const reconcileClock = () => {
      const now = Date.now();
      setRemainingSeconds(Math.max(0, Math.ceil((game.deadline - now) / 1_000)));
      if (now < game.deadline || actedQuestion.current === key || !beginAction()) return;
      actedQuestion.current = key;
      const expired = expireQuestion(game, now);
      if (expired.status === 'feedback') {
        repository.saveSession(expired);
        setView({ screen: 'feedback', game: expired });
        void haptics.incorrectAnswer();
        refreshStored();
      } else endAction();
    };

    reconcileClock();
    const intervalId = window.setInterval(reconcileClock, 200);
    window.addEventListener('orientationchange', reconcileClock);
    document.addEventListener('visibilitychange', reconcileClock);
    const saveBeforeExit = () => repository.saveSession(game);
    window.addEventListener('pagehide', saveBeforeExit);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('orientationchange', reconcileClock);
      document.removeEventListener('visibilitychange', reconcileClock);
      window.removeEventListener('pagehide', saveBeforeExit);
    };
  }, [beginAction, endAction, haptics, refreshStored, repository, view]);

  return {
    view,
    stored,
    catalogState,
    remainingSeconds,
    retryManifest,
    showLevels,
    startNewLevel,
    resumeSession,
    leaveGame,
    chooseAnswer,
    useLifeline,
    nextAfterFeedback,
    openLeaderboard,
    openNoAds,
    openSettings,
    closeOverlay,
    returnFromEmpty,
    setAdsRemoved,
    setHapticsEnabled,
    getUnlockedQuizzes: getUnlockedQuizzesForPath,
  };
}
