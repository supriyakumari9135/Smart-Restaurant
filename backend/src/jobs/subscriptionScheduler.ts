import { subscriptionService } from '../services/subscription.service';
import { logger } from '../utils/logger';

const SIX_HOURS_MS = 6 * 60 * 60 * 1000;

let schedulerTimer: NodeJS.Timeout | null = null;
let startupTimer: NodeJS.Timeout | null = null;
let jobRunning = false;

async function executeSweep(): Promise<void> {
  if (jobRunning) {
    return;
  }
  jobRunning = true;
  try {
    const [summary, reconcileSummary] = await Promise.all([
      subscriptionService.runLifecycleAndReminderJob(new Date()),
      subscriptionService.reconcilePendingSubscriptionPayments({ limit: 25 }),
    ]);
    if (
      summary.expiredCount > 0 ||
      summary.remindersSent > 0 ||
      reconcileSummary.reconciled > 0
    ) {
      logger.info('Subscription lifecycle sweep completed', {
        ...summary,
        reconciledPayments: reconcileSummary.reconciled,
      });
    }
  } catch (error) {
    logger.error('Subscription lifecycle sweep failed', {
      message: error instanceof Error ? error.message : String(error),
    });
  } finally {
    jobRunning = false;
  }
}

export function startSubscriptionScheduler(): void {
  if (process.env.NODE_ENV === 'test' || schedulerTimer) {
    return;
  }

  startupTimer = setTimeout(() => {
    void executeSweep();
  }, 5000);
  startupTimer.unref();

  schedulerTimer = setInterval(() => {
    void executeSweep();
  }, SIX_HOURS_MS);
  schedulerTimer.unref();

  logger.info('Subscription lifecycle & expiry reminder scheduler started', {
    intervalMs: SIX_HOURS_MS,
  });
}

export function stopSubscriptionScheduler(): void {
  if (startupTimer) {
    clearTimeout(startupTimer);
    startupTimer = null;
  }
  if (schedulerTimer) {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
  }
}
