import mongoose, { ClientSession } from 'mongoose';
import { logger } from './logger';

/**
 * Executes a database operation inside a MongoDB ACID transaction when connected
 * to a replica set (MongoDB Atlas / MongoMemoryReplSet).
 */
export async function runInTransaction<T>(
  operation: (session: ClientSession) => Promise<T>
): Promise<T> {
  const session = await mongoose.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await operation(session);
    });
    return result;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes('Transaction numbers are only allowed on a replica set')) {
      logger.warn(
        'Standalone MongoDB detected without replica set; falling back to non-transactional execution in non-production.'
      );
      if (process.env.NODE_ENV === 'production') {
        throw error;
      }
      return operation(undefined as unknown as ClientSession);
    }
    throw error;
  } finally {
    await session.endSession();
  }
}
