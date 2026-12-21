import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { config } from '../config.ts';
import { getDb } from '../db/index.ts';
import {
  findActiveSession,
  setPersistentCookie,
  type SafeCustomer,
} from '../services/auth.ts';

declare global {
  namespace Express {
    interface Request {
      requestId?: string;
      customer?: SafeCustomer | null;
      sessionId?: number | null;
      rawSessionToken?: string | null;
      rawBody?: string;
    }
  }
}

export function attachRequestId(req: Request, res: Response, next: NextFunction): void {
  const incoming = req.headers['x-request-id'];
  const id =
    typeof incoming === 'string' && incoming.length <= 64
      ? incoming
      : crypto.randomUUID();
  req.requestId = id;
  res.setHeader('X-Request-Id', id);
  next();
}

export function resolveAuthSession(req: Request, res: Response, next: NextFunction): void {
  req.customer = null;
  req.sessionId = null;
  req.rawSessionToken = null;

  let rawToken: string | undefined;
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    rawToken = authHeader.slice(7).trim();
  } else if (req.cookies && typeof req.cookies[config.sessionCookieName] === 'string') {
    rawToken = req.cookies[config.sessionCookieName];
  }

  if (!rawToken) {
    return next();
  }

  const db = getDb();
  const active = findActiveSession(db, rawToken);
  if (!active) {
    return next();
  }

  req.customer = active.customer;
  req.sessionId = active.sessionId;
  req.rawSessionToken = rawToken;

  if (active.shouldRenew && !authHeader) {
    setPersistentCookie(
      req,
      res,
      config.sessionCookieName,
      rawToken,
      config.sessionTtlDays * 24 * 60 * 60,
    );
  }
  next();
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  if (!req.customer) {
    res.status(401).json({
      error: 'Please sign in to access this feature.',
      code: 'AUTH_REQUIRED',
      requestId: req.requestId,
    });
    return;
  }
  next();
}

/**
 * CSRF protection for cookie-authenticated mutating requests.
 * Accepts either same-host Origin/Referer OR the custom X-Requested-With header.
 */
export function verifyCsrfOrigin(req: Request, res: Response, next: NextFunction): void {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    return next();
  }
  // Webhooks authenticate via HMAC signature instead of browser CSRF
  if (req.path === '/api/payments/webhook') {
    return next();
  }
  // Bearer-token requests are not automatically attached by browsers
  if (
    typeof req.headers.authorization === 'string' &&
    req.headers.authorization.startsWith('Bearer ')
  ) {
    return next();
  }

  const customHeader = req.headers['x-requested-with'];
  if (customHeader === 'AlderMoss-Storefront') {
    return next();
  }

  const origin = req.headers.origin;
  const hostHeader = (req.headers['x-forwarded-host'] || req.headers.host || '')
    .toString()
    .split(',')[0]
    .trim();

  if (typeof origin === 'string' && origin.length > 0) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === hostHeader) {
        return next();
      }
    } catch {
      // fall through to rejection
    }
    res.status(403).json({
      error: 'Request origin could not be verified.',
      code: 'CSRF_ORIGIN_MISMATCH',
      requestId: req.requestId,
    });
    return;
  }

  next();
}

interface RateBucket {
  count: number;
  resetAt: number;
}

export function createRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  keyPrefix: string;
}) {
  const buckets = new Map<string, RateBucket>();

  return (req: Request, res: Response, next: NextFunction): void => {
    const ip =
      (req.headers['x-forwarded-for']?.toString().split(',')[0] || req.ip || 'unknown').trim();
    const key = `${options.keyPrefix}:${ip}`;
    const now = Date.now();
    const current = buckets.get(key);

    if (!current || now >= current.resetAt) {
      buckets.set(key, { count: 1, resetAt: now + options.windowMs });
      // Light cleanup if map grows large
      if (buckets.size > 5000) {
        for (const [k, v] of buckets.entries()) {
          if (now >= v.resetAt) buckets.delete(k);
        }
      }
      return next();
    }

    if (current.count >= options.maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((current.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: 'Too many requests. Please wait a moment and try again.',
        code: 'RATE_LIMITED',
        retryAfterSeconds: retryAfterSec,
        requestId: req.requestId,
      });
      return;
    }

    current.count += 1;
    next();
  };
}
