import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import type { StaffRole, StaffUser } from '../src/types/menu.ts';
import type { AppRepository } from './db.ts';

export const SESSION_COOKIE_NAME = 'nl_session';

const FALLBACK_SESSION_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  return process.env.SESSION_SECRET?.trim() || FALLBACK_SESSION_SECRET;
}

export interface SessionPayload {
  uid: string;
  username: string;
  role: StaffRole;
  exp: number;
}

export interface AuthedRequest extends Request {
  staffUser?: StaffUser;
}

export function signSessionToken(payload: SessionPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  const expectedBuf = Buffer.from(expectedSig);
  const sigBuf = Buffer.from(sig);
  if (expectedBuf.length !== sigBuf.length || !crypto.timingSafeEqual(expectedBuf, sigBuf)) {
    return null;
  }
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as SessionPayload;
    if (!payload.uid || !payload.role || Date.now() > payload.exp) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function setSessionCookie(req: Request, res: Response, token: string) {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${12 * 60 * 60}`,
    isHttps ? 'SameSite=None' : 'SameSite=Strict',
  ];
  if (isHttps) {
    parts.push('Secure', 'Partitioned');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(req: Request, res: Response) {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
    isHttps ? 'SameSite=None' : 'SameSite=Strict',
  ];
  if (isHttps) {
    parts.push('Secure', 'Partitioned');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function requireAuth(repo: AppRepository, options?: { allowForcePasswordChange?: boolean }) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    // Origin / custom header CSRF protection for cookie-authenticated state-changing requests
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
      const origin = req.headers.origin;
      const host = (req.headers['x-forwarded-host'] as string) || req.headers.host;
      const requestedWith = req.headers['x-requested-with'];
      if (origin && host) {
        try {
          const originHost = new URL(origin).host;
          if (originHost !== host && requestedWith !== 'XMLHttpRequest') {
            res.status(403).json({ error: 'Permintaan lintas origin ditolak.' });
            return;
          }
        } catch {
          res.status(403).json({ error: 'Origin tidak valid.' });
          return;
        }
      }
    }

    const cookieToken = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    const authHeader = req.headers.authorization;
    const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined;
    const rawToken = cookieToken || bearerToken;

    if (!rawToken) {
      res.status(401).json({ error: 'Autentikasi diperlukan.' });
      return;
    }

    const payload = verifySessionToken(rawToken);
    if (!payload) {
      res.status(401).json({ error: 'Sesi kedaluwarsa atau tidak valid.' });
      return;
    }

    const dbUser = repo.getUserById(payload.uid);
    if (!dbUser || !dbUser.active) {
      res.status(401).json({ error: 'Akun tidak aktif atau tidak ditemukan.' });
      return;
    }

    if (dbUser.forcePasswordChange && !options?.allowForcePasswordChange) {
      res.status(403).json({
        error: 'Anda harus mengganti password awal terlebih dahulu.',
        code: 'PASSWORD_CHANGE_REQUIRED',
      });
      return;
    }

    req.staffUser = {
      id: dbUser.id,
      username: dbUser.username,
      displayName: dbUser.displayName,
      role: dbUser.role,
      active: dbUser.active,
      forcePasswordChange: dbUser.forcePasswordChange,
      createdAt: dbUser.createdAt,
    };

    next();
  };
}

export function requireRole(...roles: StaffRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.staffUser) {
      res.status(401).json({ error: 'Autentikasi diperlukan.' });
      return;
    }
    if (!roles.includes(req.staffUser.role)) {
      res.status(403).json({ error: 'Anda tidak memiliki izin untuk aksi ini.' });
      return;
    }
    next();
  };
}
