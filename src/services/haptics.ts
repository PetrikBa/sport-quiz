import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';

export interface HapticsDriver {
  impact(options: { style: ImpactStyle }): Promise<void>;
  notification(options: { type: NotificationType }): Promise<void>;
}

export interface HapticsAdapter {
  levelStarted(): Promise<void>;
  correctAnswer(): Promise<void>;
  incorrectAnswer(): Promise<void>;
  levelCompleted(passed: boolean): Promise<void>;
}

export function createHapticsAdapter(
  isEnabled: () => boolean,
  driver: HapticsDriver = Haptics,
): HapticsAdapter {
  const run = async (action: () => Promise<void>): Promise<void> => {
    try {
      if (isEnabled()) await action();
    } catch {
      // Haptics are optional and must never interrupt gameplay.
    }
  };

  return {
    levelStarted: () => run(() => driver.impact({ style: ImpactStyle.Light })),
    correctAnswer: () => run(() => driver.notification({ type: NotificationType.Success })),
    incorrectAnswer: () => run(() => driver.notification({ type: NotificationType.Error })),
    levelCompleted: (passed) => run(() => driver.notification({
      type: passed ? NotificationType.Success : NotificationType.Warning,
    })),
  };
}

