import mongoose from 'mongoose';
import { env } from './env';
import { logger } from '../utils/logger';

export type DatabaseStatus = 'connected' | 'connecting' | 'disconnected' | 'not_configured';

let listenersRegistered = false;

function registerConnectionListeners(): void {
  if (listenersRegistered) {
    return;
  }
  listenersRegistered = true;

  mongoose.connection.on('connected', () => {
    logger.info('MongoDB Atlas connected', {
      host: mongoose.connection.host,
      dbName: mongoose.connection.name,
    });
  });

  mongoose.connection.on('error', (error: Error) => {
    logger.error('MongoDB connection error', { message: error.message });
  });

  mongoose.connection.on('disconnected', () => {
    logger.warn('MongoDB disconnected');
  });
}

export async function connectDatabase(): Promise<boolean> {
  if (!env.MONGODB_URI) {
    logger.warn(
      'MONGODB_URI is not configured. Skipping database connection; Atlas connectivity ready once URI is set.'
    );
    return false;
  }

  registerConnectionListeners();

  try {
    await mongoose.connect(env.MONGODB_URI, {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 5000,
    });
    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown database error';
    logger.error('Failed to connect to MongoDB Atlas', { message });
    throw error;
  }
}

export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState === 0) {
    return;
  }

  await mongoose.disconnect();
  logger.info('MongoDB connection closed gracefully');
}

export function getDatabaseStatus(): DatabaseStatus {
  if (!env.MONGODB_URI) {
    return 'not_configured';
  }

  switch (mongoose.connection.readyState) {
    case 1:
      return 'connected';
    case 2:
      return 'connecting';
    default:
      return 'disconnected';
  }
}
