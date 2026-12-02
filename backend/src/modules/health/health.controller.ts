import { Request, Response } from 'express';
import { getDatabaseStatus } from '../../config/database';
import { env } from '../../config/env';
import { HTTP_STATUS } from '../../constants/httpStatus';

export const getHealthStatus = (_req: Request, res: Response): void => {
  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Smart Restaurant OS API is running',
    environment: env.NODE_ENV,
    timestamp: new Date().toISOString(),
    database: {
      status: getDatabaseStatus(),
    },
  });
};
