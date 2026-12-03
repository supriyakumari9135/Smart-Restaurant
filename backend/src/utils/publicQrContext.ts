import { HTTP_STATUS } from '../constants/httpStatus';
import { IRestaurant, Restaurant } from '../models/restaurant.model';
import { ITable, Table } from '../models/table.model';
import { ITableSession, TableSession } from '../models/tableSession.model';
import { AppError } from './AppError';
import { hashToken, timingSafeEqualHex } from './crypto';

export interface ResolvedPublicQrContext {
  restaurant: IRestaurant;
  table: ITable;
  session: ITableSession | null;
}

export async function resolvePublicQrTableAndSession(params: {
  slug: string;
  qrToken: string;
  requireActiveSession?: boolean;
}): Promise<ResolvedPublicQrContext> {
  const normalizedSlug = params.slug.trim().toLowerCase();
  const trimmedToken = params.qrToken.trim();
  if (!trimmedToken) {
    throw new AppError('Table QR token is required', HTTP_STATUS.BAD_REQUEST, 'QR_TOKEN_REQUIRED');
  }

  const restaurant = await Restaurant.findOne({ slug: normalizedSlug }).exec();
  if (!restaurant || restaurant.status !== 'ACTIVE') {
    throw new AppError(
      'Restaurant not found or currently unavailable',
      HTTP_STATUS.NOT_FOUND,
      'RESTAURANT_UNAVAILABLE'
    );
  }

  const tokenHash = hashToken(trimmedToken);
  const table = await Table.findOne({
    restaurantId: restaurant._id,
    qrToken: tokenHash,
  }).exec();

  if (
    !table ||
    !timingSafeEqualHex(table.qrToken, tokenHash) ||
    !table.isActive ||
    table.status === 'INACTIVE'
  ) {
    throw new AppError(
      'This QR code is invalid, rotated, or disabled for this restaurant',
      HTTP_STATUS.NOT_FOUND,
      'QR_NOT_FOUND'
    );
  }

  const now = new Date();
  const activeSessions = await TableSession.find({
    restaurantId: restaurant._id,
    tableId: table._id,
    status: 'ACTIVE',
  })
    .sort({ openedAt: -1 })
    .exec();

  let validSession: ITableSession | null = null;
  for (const candidate of activeSessions) {
    if (candidate.expiresAt <= now) {
      await TableSession.updateOne(
        { _id: candidate._id, status: 'ACTIVE' },
        { $set: { status: 'EXPIRED' } }
      );
    } else if (!validSession) {
      validSession = candidate;
    }
  }

  if (params.requireActiveSession && !validSession) {
    throw new AppError(
      'No active table session found. Please ask a staff member to open your table.',
      HTTP_STATUS.BAD_REQUEST,
      'NO_ACTIVE_TABLE_SESSION'
    );
  }

  return {
    restaurant,
    table,
    session: validSession,
  };
}
