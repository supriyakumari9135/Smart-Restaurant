import { Server as SocketIOServer, Socket } from 'socket.io';
import { SOCKET_EVENTS } from '../constants/socketEvents';
import { logger } from '../utils/logger';

export function registerSocketHandlers(io: SocketIOServer): void {
  // Phase 2+ placeholder: attach authentication & tenant authorization middleware here
  // io.use(socketAuthMiddleware);

  io.on(SOCKET_EVENTS.CONNECTION, (socket: Socket) => {
    logger.info('Socket client connected', {
      socketId: socket.id,
      transport: socket.conn.transport.name,
    });

    socket.on(SOCKET_EVENTS.DISCONNECT, (reason: string) => {
      logger.info('Socket client disconnected', {
        socketId: socket.id,
        reason,
      });
    });

    socket.on('error', (error: Error) => {
      logger.error('Socket error', {
        socketId: socket.id,
        message: error.message,
      });
    });
  });
}
