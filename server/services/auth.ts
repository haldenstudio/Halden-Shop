import crypto from 'node:crypto';
import type Database from 'better-sqlite3';
import type { Request, Response } from 'express';
import { config } from '../config.ts';

const SCRYPT_KEY_LEN = 64;
const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;

export interface SafeCustomer {
  id: number;
  fullName: string;
  email: string;
  phone: string | null;
  emailVerified: boolean;
  createdAt: string;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto
    .scryptSync(password, salt, SCRYPT_KEY_LEN, {
      N: SCRYPT_N,
      r: SCRYPT_R,
      p: SCRYPT_P,
    })
    .toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, originalHex] = parts;
  if (!salt || !originalHex) return false;
  const original = Buffer.from(originalHex, 'hex');
  const derived = crypto.scryptSync(password, salt, original.length, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
  });
  return (
    derived.length === original.length && crypto.timingSafeEqual(derived, original)
  );
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function generateSecureToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

export function toSafeCustomer(row: {
  id: number;
  full_name: string;
  email: string;
  phone: string | null;
  email_verified_at: string | null;
  created_at: string;
}): SafeCustomer {
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    phone: row.phone,
    emailVerified: Boolean(row.email_verified_at),
    createdAt: row.created_at,
  };
}

export function isHttpsRequest(req: Request): boolean {
  if (req.secure) return true;
  const proto = req.headers['x-forwarded-proto'];
  if (typeof proto === 'string' && proto.split(',')[0].trim() === 'https') {
    return true;
  }
  return config.isProduction;
}

export function setPersistentCookie(
  req: Request,
  res: Response,
  name: string,
  value: string,
  maxAgeSeconds: number,
): void {
  const secure = isHttpsRequest(req);
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (secure) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.append('Set-Cookie', parts.join('; '));
}

export function clearPersistentCookie(
  req: Request,
  res: Response,
  name: string,
): void {
  const secure = isHttpsRequest(req);
  const parts = [`${name}=`, 'Path=/', 'HttpOnly', 'Max-Age=0'];
  if (secure) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.append('Set-Cookie', parts.join('; '));
}

export function createSession(
  db: Database.Database,
  customerId: number,
  userAgent?: string,
  ipAddress?: string,
): { rawToken: string; expiresAt: Date } {
  const rawToken = generateSecureToken();
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(
    Date.now() + config.sessionTtlDays * 24 * 60 * 60 * 1000,
  );

  db.prepare(`
    INSERT INTO sessions (token_hash, customer_id, user_agent, ip_address, expires_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(
    tokenHash,
    customerId,
    (userAgent || '').slice(0, 255),
    (ipAddress || '').slice(0, 64),
    expiresAt.toISOString(),
  );

  return { rawToken, expiresAt };
}

export function findActiveSession(
  db: Database.Database,
  rawToken: string,
): { sessionId: number; customer: SafeCustomer; shouldRenew: boolean } | null {
  const tokenHash = hashToken(rawToken);
  const row = db
    .prepare(`
      SELECT
        s.id AS session_id,
        s.expires_at,
        s.revoked_at,
        c.id,
        c.full_name,
        c.email,
        c.phone,
        c.email_verified_at,
        c.created_at
      FROM sessions s
      JOIN customers c ON c.id = s.customer_id
      WHERE s.token_hash = ?
    `)
    .get(tokenHash) as
    | {
        session_id: number;
        expires_at: string;
        revoked_at: string | null;
        id: number;
        full_name: string;
        email: string;
        phone: string | null;
        email_verified_at: string | null;
        created_at: string;
      }
    | undefined;

  if (!row || row.revoked_at) return null;
  const expiresMs = Date.parse(row.expires_at);
  if (!Number.isFinite(expiresMs) || expiresMs <= Date.now()) {
    return null;
  }

  // Sliding renewal only when < 15 days remain so active customers stay logged in smoothly
  const halfLifeMs = (config.sessionTtlDays * 24 * 60 * 60 * 1000) / 2;
  const shouldRenew = expiresMs - Date.now() < halfLifeMs;

  if (shouldRenew) {
    const extended = new Date(
      Date.now() + config.sessionTtlDays * 24 * 60 * 60 * 1000,
    ).toISOString();
    db.prepare('UPDATE sessions SET expires_at = ? WHERE id = ?').run(
      extended,
      row.session_id,
    );
  }

  return {
    sessionId: row.session_id,
    customer: toSafeCustomer(row),
    shouldRenew,
  };
}

export function revokeSessionByToken(db: Database.Database, rawToken: string): void {
  const tokenHash = hashToken(rawToken);
  db.prepare(
    "UPDATE sessions SET revoked_at = datetime('now') WHERE token_hash = ? AND revoked_at IS NULL",
  ).run(tokenHash);
}

export function revokeAllCustomerSessions(
  db: Database.Database,
  customerId: number,
  exceptSessionId?: number,
): void {
  if (exceptSessionId) {
    db.prepare(
      "UPDATE sessions SET revoked_at = datetime('now') WHERE customer_id = ? AND id != ? AND revoked_at IS NULL",
    ).run(customerId, exceptSessionId);
  } else {
    db.prepare(
      "UPDATE sessions SET revoked_at = datetime('now') WHERE customer_id = ? AND revoked_at IS NULL",
    ).run(customerId);
  }
}

export function createPasswordResetToken(
  db: Database.Database,
  customerId: number,
): string {
  const rawToken = generateSecureToken();
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString(); // 1 hour

  db.prepare(
    "UPDATE password_resets SET used_at = datetime('now') WHERE customer_id = ? AND used_at IS NULL",
  ).run(customerId);

  db.prepare(`
    INSERT INTO password_resets (customer_id, token_hash, expires_at)
    VALUES (?, ?, ?)
  `).run(customerId, tokenHash, expiresAt);

  return rawToken;
}

export function consumePasswordResetToken(
  db: Database.Database,
  rawToken: string,
  newPassword: string,
): { ok: true; customerId: number } | { ok: false; error: string } {
  const tokenHash = hashToken(rawToken);
  const tx = db.transaction(() => {
    const row = db
      .prepare('SELECT id, customer_id, expires_at, used_at FROM password_resets WHERE token_hash = ?')
      .get(tokenHash) as
      | { id: number; customer_id: number; expires_at: string; used_at: string | null }
      | undefined;

    if (!row || row.used_at) {
      return { ok: false as const, error: 'This password reset link is invalid or has already been used.' };
    }
    if (Date.parse(row.expires_at) <= Date.now()) {
      return { ok: false as const, error: 'This password reset link has expired. Please request a new one.' };
    }

    const newHash = hashPassword(newPassword);
    db.prepare(
      "UPDATE customers SET password_hash = ?, updated_at = datetime('now') WHERE id = ?",
    ).run(newHash, row.customer_id);
    db.prepare(
      "UPDATE password_resets SET used_at = datetime('now') WHERE id = ?",
    ).run(row.id);
    revokeAllCustomerSessions(db, row.customer_id);
    return { ok: true as const, customerId: row.customer_id };
  });
  return tx();
}

export function createEmailVerificationToken(
  db: Database.Database,
  customerId: number,
): string {
  const rawToken = generateSecureToken();
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  db.prepare(`
    INSERT INTO email_verifications (customer_id, token_hash, expires_at)
    VALUES (?, ?, ?)
  `).run(customerId, tokenHash, expiresAt);
  return rawToken;
}

export function consumeEmailVerificationToken(
  db: Database.Database,
  rawToken: string,
): boolean {
  const tokenHash = hashToken(rawToken);
  const row = db
    .prepare(
      'SELECT id, customer_id, expires_at, used_at FROM email_verifications WHERE token_hash = ?',
    )
    .get(tokenHash) as
    | { id: number; customer_id: number; expires_at: string; used_at: string | null }
    | undefined;
  if (!row || row.used_at || Date.parse(row.expires_at) <= Date.now()) {
    return false;
  }
  const tx = db.transaction(() => {
    db.prepare(
      "UPDATE customers SET email_verified_at = datetime('now'), updated_at = datetime('now') WHERE id = ?",
    ).run(row.customer_id);
    db.prepare(
      "UPDATE email_verifications SET used_at = datetime('now') WHERE id = ?",
    ).run(row.id);
  });
  tx();
  return true;
}

export function hashIp(ip: string): string {
  return crypto
    .createHmac('sha256', config.sessionSecret)
    .update(ip || 'unknown')
    .digest('hex')
    .slice(0, 32);
}
