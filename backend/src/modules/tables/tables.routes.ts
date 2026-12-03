import { Router } from 'express';
import { PERMISSIONS } from '../../constants/permissions';
import {
  authenticate,
  requirePermission,
  requireRestaurantMembership,
} from '../../middleware/auth.middleware';
import { validateRequest } from '../../middleware/validate';
import {
  bulkCreateTables,
  closeTableSession,
  createReservation,
  createTable,
  deleteTable,
  downloadTableQr,
  getTableById,
  getTableHistory,
  listActiveSessions,
  listReservations,
  listTableFloors,
  listTables,
  listTablesWithQr,
  markTableCleaned,
  openTableSession,
  regenerateTableQr,
  updateReservationStatus,
  updateTable,
  updateTableStatus,
} from './tables.controller';
import {
  bulkCreateTablesSchema,
  closeSessionSchema,
  createReservationSchema,
  createTableSchema,
  listHistoryQuerySchema,
  listReservationsQuerySchema,
  listTablesQuerySchema,
  openSessionSchema,
  updateReservationStatusSchema,
  updateTableSchema,
  updateTableStatusSchema,
} from './tables.validation';

const tablesRouter = Router();

tablesRouter.use(authenticate, requireRestaurantMembership);

// Static sub-routes MUST precede parameterized /:id routes
tablesRouter.get(
  '/',
  requirePermission(PERMISSIONS.TABLES_READ),
  validateRequest({ query: listTablesQuerySchema }),
  listTables
);

tablesRouter.get('/floors', requirePermission(PERMISSIONS.TABLES_READ), listTableFloors);

tablesRouter.get('/qr/list', requirePermission(PERMISSIONS.QR_MANAGE), listTablesWithQr);

tablesRouter.get(
  '/sessions/active',
  requirePermission(PERMISSIONS.TABLES_READ),
  listActiveSessions
);

tablesRouter.get(
  '/reservations',
  requirePermission(PERMISSIONS.TABLES_READ),
  validateRequest({ query: listReservationsQuerySchema }),
  listReservations
);

tablesRouter.patch(
  '/reservations/:reservationId/status',
  requirePermission(PERMISSIONS.RESERVATIONS_MANAGE),
  validateRequest({ body: updateReservationStatusSchema }),
  updateReservationStatus
);

tablesRouter.post(
  '/bulk',
  requirePermission(PERMISSIONS.TABLES_CREATE),
  validateRequest({ body: bulkCreateTablesSchema }),
  bulkCreateTables
);

tablesRouter.post(
  '/',
  requirePermission(PERMISSIONS.TABLES_CREATE),
  validateRequest({ body: createTableSchema }),
  createTable
);

tablesRouter.get('/:id', requirePermission(PERMISSIONS.TABLES_READ), getTableById);

tablesRouter.put(
  '/:id',
  requirePermission(PERMISSIONS.TABLES_UPDATE),
  validateRequest({ body: updateTableSchema }),
  updateTable
);

tablesRouter.patch(
  '/:id/status',
  requirePermission(PERMISSIONS.TABLES_UPDATE),
  validateRequest({ body: updateTableStatusSchema }),
  updateTableStatus
);

tablesRouter.post(
  '/:id/mark-cleaned',
  requirePermission(PERMISSIONS.TABLES_UPDATE),
  markTableCleaned
);

tablesRouter.delete('/:id', requirePermission(PERMISSIONS.TABLES_DELETE), deleteTable);

tablesRouter.post(
  '/:id/sessions/open',
  requirePermission(PERMISSIONS.SESSIONS_MANAGE),
  validateRequest({ body: openSessionSchema }),
  openTableSession
);

tablesRouter.post(
  '/:id/sessions/:sessionId/close',
  requirePermission(PERMISSIONS.SESSIONS_MANAGE),
  validateRequest({ body: closeSessionSchema }),
  closeTableSession
);

tablesRouter.post(
  '/:id/reservations',
  requirePermission(PERMISSIONS.RESERVATIONS_MANAGE),
  validateRequest({ body: createReservationSchema }),
  createReservation
);

tablesRouter.get(
  '/:id/history',
  requirePermission(PERMISSIONS.TABLES_READ),
  validateRequest({ query: listHistoryQuerySchema }),
  getTableHistory
);

tablesRouter.get('/:id/qr/download', requirePermission(PERMISSIONS.QR_MANAGE), downloadTableQr);

tablesRouter.post(
  '/:id/qr/regenerate',
  requirePermission(PERMISSIONS.QR_MANAGE),
  regenerateTableQr
);

export { tablesRouter };
