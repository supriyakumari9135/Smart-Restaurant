/**
 * Secure CLI bootstrap script to provision an initial SUPER_ADMIN account.
 * Credentials are read strictly from environment variables (never hardcoded):
 *   SUPER_ADMIN_NAME
 *   SUPER_ADMIN_EMAIL
 *   SUPER_ADMIN_PASSWORD
 *
 * Usage:
 *   SUPER_ADMIN_NAME="..." SUPER_ADMIN_EMAIL="..." SUPER_ADMIN_PASSWORD="..." npm run seed:super-admin
 */
import dotenv from 'dotenv';
import { connectDatabase, disconnectDatabase } from '../config/database';
import { User } from '../models/user.model';
import { passwordPolicySchema } from '../modules/auth/auth.validation';
import { auditService } from '../services/audit.service';
import { normalizeEmail } from '../utils/crypto';
import { logger } from '../utils/logger';
import { hashPassword } from '../utils/password';

dotenv.config();

async function seedSuperAdmin(): Promise<void> {
  const name = process.env.SUPER_ADMIN_NAME?.trim();
  const email = process.env.SUPER_ADMIN_EMAIL?.trim();
  const password = process.env.SUPER_ADMIN_PASSWORD;

  if (!name || !email || !password) {
    throw new Error(
      'Missing required environment variables: SUPER_ADMIN_NAME, SUPER_ADMIN_EMAIL, SUPER_ADMIN_PASSWORD'
    );
  }

  const passwordCheck = passwordPolicySchema.safeParse(password);
  if (!passwordCheck.success) {
    throw new Error(
      `SUPER_ADMIN_PASSWORD failed policy: ${passwordCheck.error.issues[0]?.message ?? 'weak password'}`
    );
  }

  const connected = await connectDatabase();
  if (!connected) {
    throw new Error('MONGODB_URI must be configured before seeding a Super Admin');
  }

  const normalized = normalizeEmail(email);
  const existing = await User.findOne({ normalizedEmail: normalized });

  if (existing) {
    if (existing.isSuperAdmin) {
      logger.info('Super Admin account already exists; no changes made', { email: normalized });
      return;
    }
    throw new Error(
      `Cannot elevate existing non-admin account (${normalized}) automatically. Use a dedicated Super Admin email.`
    );
  }

  const passwordHash = await hashPassword(password);
  const adminUser = await User.create({
    name,
    email,
    normalizedEmail: normalized,
    passwordHash,
    emailVerified: true,
    accountStatus: 'ACTIVE',
    isSuperAdmin: true,
  });

  await auditService.record({
    actorUserId: adminUser._id,
    action: 'admin.super_admin_bootstrapped',
    targetType: 'User',
    targetId: adminUser._id,
  });

  logger.info('Super Admin provisioned successfully', {
    userId: adminUser._id.toString(),
    email: adminUser.email,
  });
}

void seedSuperAdmin()
  .then(async () => {
    await disconnectDatabase();
    process.exit(0);
  })
  .catch(async (error: unknown) => {
    logger.error('Super Admin seed failed', {
      message: error instanceof Error ? error.message : String(error),
    });
    await disconnectDatabase();
    process.exit(1);
  });
