import jwt, { SignOptions } from 'jsonwebtoken';
import { env } from '../config/env';
import { UserRole } from '../constants/roles';

export interface AuthTokenPayload {
  sub: string;
  restaurantId?: string;
  role: UserRole;
  tokenType: 'access' | 'refresh';
}

export function signAccessToken(
  payload: Omit<AuthTokenPayload, 'tokenType'>,
  expiresIn: SignOptions['expiresIn'] = '15m'
): string {
  return jwt.sign({ ...payload, tokenType: 'access' }, env.JWT_ACCESS_SECRET, {
    expiresIn,
  });
}

export function signRefreshToken(
  payload: Omit<AuthTokenPayload, 'tokenType'>,
  expiresIn: SignOptions['expiresIn'] = '7d'
): string {
  return jwt.sign({ ...payload, tokenType: 'refresh' }, env.JWT_REFRESH_SECRET, {
    expiresIn,
  });
}

export function verifyAccessToken(token: string): AuthTokenPayload {
  return jwt.verify(token, env.JWT_ACCESS_SECRET) as AuthTokenPayload;
}

export function verifyRefreshToken(token: string): AuthTokenPayload {
  return jwt.verify(token, env.JWT_REFRESH_SECRET) as AuthTokenPayload;
}
