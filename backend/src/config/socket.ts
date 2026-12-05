import { Server as HttpServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { env } from './env';
import { registerSocketHandlers } from '../sockets';
import { logger } from '../utils/logger';

let ioInstance: SocketIOServer | null = null;

export function initializeSocketServer(httpServer: HttpServer): SocketIOServer {
  ioInstance = new SocketIOServer(httpServer, {
    cors: {
      origin: env.CLIENT_ORIGINS,
      methods: ['GET', 'POST'],
      credentials: true,
    },
    transports: ['websocket', 'polling'],
    pingTimeout: 20_000,
    pingInterval: 25_000,
    maxHttpBufferSize: 1e6,
  });

  registerSocketHandlers(ioInstance);
  logger.info('Socket.IO foundation initialized', {
    allowedOrigins: env.CLIENT_ORIGINS,
  });

  return ioInstance;
}

export function getSocketServer(): SocketIOServer | null {
  return ioInstance;
}

export async function closeSocketServer(): Promise<void> {
  if (!ioInstance) {
    return;
  }

  await new Promise<void>((resolve) => {
    ioInstance?.close(() => {
      logger.info('Socket.IO server closed');
      ioInstance = null;
      resolve();
    });
  });
}
