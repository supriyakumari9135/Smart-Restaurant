import jwt, { SignOptions } from 'jsonwebtoken';
import { env } from '../config/env';
import { UserRole } from '../constants/roles';

export interface AccessTokenPayload {
  sub: string;
  role: UserRole;
  isSuperAdmin?: boolean;
  restaurantId?: string;
  membershipId?: string;
  tokenType: 'access';
}

export interface RefreshTokenPayload {
  sub: string;
  familyId: string;
  jti: string;
  activeRestaurantId?: string;
  tokenType: 'refresh';
}

const JWT_ISSUER = 'smart-restaurant-os';
const JWT_AUDIENCE = 'smart-restaurant-os-api';
const JWT_ALGORITHM = 'HS256' as const;

export function signAccessToken(
  payload: Omit<AccessTokenPayload, 'tokenType'>,
  expiresIn: SignOptions['expiresIn'] = env.JWT_ACCESS_EXPIRES_IN as SignOptions['expiresIn']
): string {
  return jwt.sign({ ...payload, tokenType: 'access' }, env.JWT_ACCESS_SECRET, {
    algorithm: JWT_ALGORITHM,
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
    expiresIn,
  });
}

export function signRefreshToken(
  payload: Omit<RefreshTokenPayload, 'tokenType'>,
  expiresIn: SignOptions['expiresIn'] = env.JWT_REFRESH_EXPIRES_IN as SignOptions['expiresIn']
): string {
  return jwt.sign({ ...payload, tokenType: 'refresh' }, env.JWT_REFRESH_SECRET, {
    algorithm: JWT_ALGORITHM,
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
    expiresIn,
  });
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, {
    algorithms: [JWT_ALGORITHM],
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
  }) as AccessTokenPayload;
  if (decoded.tokenType !== 'access') {
    throw new Error('Invalid access token type');
  }
  return decoded;
}

export function verifyRefreshToken(token: string): RefreshTokenPayload {
  const decoded = jwt.verify(token, env.JWT_REFRESH_SECRET, {
    algorithms: [JWT_ALGORITHM],
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
  }) as RefreshTokenPayload;
  if (decoded.tokenType !== 'refresh') {
    throw new Error('Invalid refresh token type');
  }
  return decoded;
}

export function parseDurationToMs(duration: string, fallbackMs: number): number {
  const match = /^(\d+)([smhd])$/i.exec(duration.trim());
  if (!match) {
    return fallbackMs;
  }
  const value = Number(match[1]);
  const unit = match[2].toLowerCase();
  const multipliers: Record<string, number> = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };
  return value * (multipliers[unit] ?? 1000);
}
