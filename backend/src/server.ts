import http from 'http';
import { createApp } from './app';
import { connectDatabase, disconnectDatabase } from './config/database';
import { env } from './config/env';
import { closeSocketServer, initializeSocketServer } from './config/socket';
import { startSubscriptionScheduler, stopSubscriptionScheduler } from './jobs/subscriptionScheduler';
import { logger } from './utils/logger';

let httpServer: http.Server | null = null;
let isShuttingDown = false;

async function shutdown(signal: string): Promise<void> {
  if (isShuttingDown) {
    return;
  }
  isShuttingDown = true;

  logger.info(`Received ${signal}. Starting graceful shutdown...`);

  const forceExitTimer = setTimeout(() => {
    logger.error('Graceful shutdown timed out; forcing exit');
    process.exit(1);
  }, 10000);
  forceExitTimer.unref();

  try {
    stopSubscriptionScheduler();
    await closeSocketServer();

    if (httpServer) {
      await new Promise<void>((resolve, reject) => {
        httpServer?.close((err) => {
          if (err) {
            reject(err);
            return;
          }
          resolve();
        });
      });
      logger.info('HTTP server closed');
    }

    await disconnectDatabase();
    clearTimeout(forceExitTimer);
    process.exit(0);
  } catch (error) {
    logger.error('Error during graceful shutdown', {
      message: error instanceof Error ? error.message : String(error),
    });
    clearTimeout(forceExitTimer);
    process.exit(1);
  }
}

async function bootstrap(): Promise<void> {
  if (!env.HAS_EXPLICIT_JWT_SECRETS && !env.IS_PRODUCTION) {
    logger.warn(
      'JWT_ACCESS_SECRET / JWT_REFRESH_SECRET not set in environment; generated ephemeral dev keys for this process.'
    );
  }

  // Attempt MongoDB Atlas connection if MONGODB_URI is configured
  await connectDatabase();

  const app = createApp();
  httpServer = http.createServer(app);
  httpServer.requestTimeout = 30_000;
  httpServer.headersTimeout = 35_000;
  httpServer.keepAliveTimeout = 65_000;

  // Initialize Socket.IO foundation on the shared HTTP server
  initializeSocketServer(httpServer);

  httpServer.listen(env.PORT, () => {
    startSubscriptionScheduler();
    logger.info('Restroonly Backend started', {
      port: env.PORT,
      environment: env.NODE_ENV,
      healthEndpoint: env.IS_PRODUCTION
        ? 'https://www.restroonly.co.in/api/v1/health'
        : `http://localhost:${env.PORT}/api/v1/health`,
    });
  });
}

process.on('SIGINT', () => {
  void shutdown('SIGINT');
});

process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});

process.on('unhandledRejection', (reason: unknown) => {
  logger.error('Unhandled Promise Rejection', {
    message: reason instanceof Error ? reason.message : String(reason),
  });
  void shutdown('unhandledRejection');
});

process.on('uncaughtException', (error: Error) => {
  logger.error('Uncaught Exception', {
    message: error.message,
    stack: env.IS_PRODUCTION ? undefined : error.stack,
  });
  void shutdown('uncaughtException');
});

void bootstrap().catch((error: unknown) => {
  logger.error('Backend failed to start', {
    message: error instanceof Error ? error.message : String(error),
  });
  process.exit(1);
});
