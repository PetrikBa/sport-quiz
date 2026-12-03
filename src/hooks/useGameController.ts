import { useCallback, useEffect, useRef, useState } from 'react';
import { getAvailableQuestionCount, getQuestionsForSubcategory } from '../data/questionCatalog.ts';
import { advanceAfterFeedback, activateFiftyFifty, expireQuestion, startLevel, submitAnswer } from '../domain/game.ts';
import type { FeedbackState, GameState, QuestionState, SummaryState } from '../domain/gameTypes.ts';
import type { Category, Level, Subcategory } from '../domain/question.ts';
import { filterQuestions } from '../domain/questionValidation.ts';
import { createBrowserStorageAdapter } from '../storage/storageAdapter.ts';
import { GameRepository } from '../storage/gameRepository.ts';
import { createHapticsAdapter } from '../services/haptics.ts';

interface MenuView { screen: 'menu' }
interface LevelsView { screen: 'levels'; category: Category; subcategory: Subcategory }
interface QuestionView { screen: 'question'; game: QuestionState }
interface FeedbackView { screen: 'feedback'; game: FeedbackState }
interface SummaryView { screen: 'summary'; game: SummaryState }
interface EmptyView {
  screen: 'empty';
  category: Category;
  subcategory: Subcategory;
  level: Level;
  available: number;
  returnTo: MenuView | LevelsView;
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
  | EmptyView
  | LeaderboardView
  | NoAdsView
  | SettingsView;

function viewForGame(game: GameState): AppView {
  switch (game.status) {
    case 'question': return { screen: 'question', game };
    case 'feedback': return { screen: 'feedback', game };
    case 'summary': return { screen: 'summary', game };
  }
}

export function useGameController() {
  const [repository] = useState(() => new GameRepository(createBrowserStorageAdapter()));
  const [haptics] = useState(() => createHapticsAdapter(() => repository.getHapticsEnabled()));
  const [view, setView] = useState<AppView>(() => ({ screen: 'menu' }));
  const [stored, setStored] = useState(() => repository.load());
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const actionLock = useRef(false);
  const actedQuestion = useRef<string | null>(null);
  const lifelineQuestion = useRef<string | null>(null);

  const refreshStored = useCallback(() => setStored(repository.load()), [repository]);

  const beginAction = useCallback((): boolean => {
    if (actionLock.current) return false;
    actionLock.current = true;
    return true;
  }, []);

  const endAction = useCallback(() => {
    actionLock.current = false;
  }, []);

  const showLevels = useCallback((subcategory: Subcategory) => {
    setView({ screen: 'levels', category: 'football', subcategory });
  }, []);

  const startNewLevel = useCallback((category: Category, subcategory: Subcategory, level: Level) => {
    if (!beginAction()) return;
    const levelView: LevelsView = { screen: 'levels', category, subcategory };
    const dataset = getQuestionsForSubcategory(subcategory);
    if (dataset.status === 'error') {
      setView({ screen: 'empty', category, subcategory, level, available: 0, returnTo: levelView });
      return;
    }
    const filtered = filterQuestions(dataset.questions, { category, subcategory, level });
    const available = filtered.status === 'success' ? filtered.questions.length : 0;
    if (filtered.status !== 'success' || available < 10) {
      setView({ screen: 'empty', category, subcategory, level, available, returnTo: levelView });
      return;
    }

    const completedLevels = repository.load().progress
      .filter((entry) => entry.category === category && entry.subcategory === subcategory && entry.completed)
      .map((entry) => entry.level);
    const now = Date.now();
    const started = startLevel(filtered.questions, level, now, completedLevels);
    if (started.status === 'error') {
      setView({ screen: 'empty', category, subcategory, level, available, returnTo: levelView });
      return;
    }
    repository.recordAttempt({ category, subcategory, level });
    repository.saveSession(started.state);
    actedQuestion.current = null;
    lifelineQuestion.current = null;
    setRemainingSeconds(Math.ceil(started.state.durationMs / 1_000));
    setView({ screen: 'question', game: started.state });
    void haptics.levelStarted();
    refreshStored();
  }, [beginAction, haptics, refreshStored, repository]);

  const resumeSession = useCallback(() => {
    if (!beginAction()) return;
    const game = repository.loadSession(Date.now());
    if (!game) {
      setStored(repository.load());
      endAction();
      return;
    }
    if (game.status !== 'summary') repository.saveSession(game);
    actedQuestion.current = null;
    lifelineQuestion.current = null;
    if (game.status === 'question') setRemainingSeconds(Math.max(0, Math.ceil((game.deadline - Date.now()) / 1_000)));
    setView(viewForGame(game));
    refreshStored();
  }, [beginAction, endAction, refreshStored, repository]);

  const leaveGame = useCallback(() => {
    if (view.screen === 'question' || view.screen === 'feedback') repository.saveSession(view.game);
    setView({ screen: 'menu' });
    refreshStored();
  }, [refreshStored, repository, view]);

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
        category: question.category,
        subcategory: question.subcategory,
        level: next.level,
        score: next.score,
        correctCount: next.correctCount,
      }, Date.now());
      void haptics.levelCompleted(next.passed);
      setView({ screen: 'summary', game: next });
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
  }, [beginAction, endAction, haptics, refreshStored, repository, view]);

  const openLeaderboard = useCallback((returnTo: ReturnableView) => {
    setView({ screen: 'leaderboard', returnTo });
  }, []);

  const openNoAds = useCallback((returnTo: ReturnableView) => {
    setView({ screen: 'shop_no_ads', returnTo });
  }, []);

  const openSettings = useCallback((returnTo: ReturnableView) => {
    setView({ screen: 'settings', returnTo });
  }, []);

  const closeOverlay = useCallback((returnTo: ReturnableView) => setView(returnTo), []);

  const returnFromEmpty = useCallback(() => {
    if (view.screen === 'empty') setView(view.returnTo);
  }, [view]);

  const setAdsRemoved = useCallback((value: boolean) => {
    repository.setAdsRemoved(value);
    refreshStored();
  }, [refreshStored, repository]);

  const setHapticsEnabled = useCallback((value: boolean) => {
    repository.setHapticsEnabled(value);
    refreshStored();
  }, [refreshStored, repository]);

  const getUnlockedLevels = useCallback((category: Category, subcategory: Subcategory) =>
    repository.getUnlockedLevels(category, subcategory), [repository]);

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
      } else {
        endAction();
      }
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
    remainingSeconds,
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
    getUnlockedLevels,
    getAvailableQuestionCount,
  };
}
