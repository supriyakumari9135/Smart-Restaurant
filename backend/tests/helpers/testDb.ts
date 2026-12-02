import fs from 'fs';
import path from 'path';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { emailService } from '../../src/services/email.service';

let replSet: MongoMemoryReplSet | null = null;

function resolveCachedSystemBinary(): string | undefined {
  const localCacheExe = path.resolve(
    __dirname,
    '../../node_modules/.cache/mongodb-memory-server/mongod-x64-win32-7.0.24.exe'
  );
  if (fs.existsSync(localCacheExe)) {
    return localCacheExe;
  }
  return undefined;
}

export async function startTestDatabase(): Promise<void> {
  const systemBinary = resolveCachedSystemBinary();
  replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: 'wiredTiger' },
    ...(systemBinary ? { binary: { systemBinary } } : {}),
  });
  const uri = replSet.getUri();
  await mongoose.connect(uri);
}

export async function clearTestDatabase(): Promise<void> {
  emailService.clearDevPreviews();
  const collections = mongoose.connection.collections;
  for (const key of Object.keys(collections)) {
    await collections[key].deleteMany({});
  }
}

export async function stopTestDatabase(): Promise<void> {
  await mongoose.disconnect();
  if (replSet) {
    await replSet.stop();
    replSet = null;
  }
}

export function extractTokenFromPreviewUrl(actionUrl?: string): string {
  if (!actionUrl) {
    throw new Error('Missing preview actionUrl');
  }
  const parsed = new URL(actionUrl);
  const token = parsed.searchParams.get('token');
  if (!token) {
    throw new Error(`No token query param in URL: ${actionUrl}`);
  }
  return token;
}

export function extractCookieMap(setCookieHeaders: string[] | string | undefined): Record<string, string> {
  const list = Array.isArray(setCookieHeaders)
    ? setCookieHeaders
    : setCookieHeaders
      ? [setCookieHeaders]
      : [];
  const map: Record<string, string> = {};
  for (const header of list) {
    const firstPart = header.split(';')[0];
    const eqIndex = firstPart.indexOf('=');
    if (eqIndex > 0) {
      const name = firstPart.slice(0, eqIndex).trim();
      const value = firstPart.slice(eqIndex + 1).trim();
      map[name] = value;
    }
  }
  return map;
}
