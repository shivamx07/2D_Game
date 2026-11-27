import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';
import type Database from 'better-sqlite3';

export interface SessionUser {
  id: number;
  fullName: string;
  email: string;
  role: 'passenger' | 'admin';
}

export interface SessionRecord {
  token: string;
  csrfToken: string;
  user: SessionUser;
  createdAt: number;
  expiresAt: number;
}

declare global {
  namespace Express {
    interface Request {
      session?: SessionRecord;
      user?: SessionUser;
    }
  }
}

const SESSION_COOKIE_NAME = 'wayfare_sid';
const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

// In-memory session store keyed by cryptographically random session token
const sessions = new Map<string, SessionRecord>();
// Anonymous CSRF tokens for pre-login requests (register/login/admin-setup)
const anonCsrfTokens = new Map<string, number>();

export function createAnonCsrfToken(): string {
  const token = crypto.randomBytes(24).toString('hex');
  anonCsrfTokens.set(token, Date.now() + 1000 * 60 * 60 * 4);
  if (anonCsrfTokens.size > 5000) {
    const now = Date.now();
    for (const [k, exp] of anonCsrfTokens.entries()) {
      if (exp < now) anonCsrfTokens.delete(k);
    }
  }
  return token;
}

export function createSession(user: SessionUser): SessionRecord {
  const token = crypto.randomBytes(32).toString('hex');
  const csrfToken = crypto.randomBytes(24).toString('hex');
  const now = Date.now();
  const record: SessionRecord = {
    token,
    csrfToken,
    user,
    createdAt: now,
    expiresAt: now + SESSION_TTL_MS,
  };
  sessions.set(token, record);
  return record;
}

export function destroySession(token: string): void {
  sessions.delete(token);
}

export function getSession(token: string): SessionRecord | undefined {
  const rec = sessions.get(token);
  if (!rec) return undefined;
  if (Date.now() > rec.expiresAt) {
    sessions.delete(token);
    return undefined;
  }
  return rec;
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(val);
  }
  return out;
}

export function setSessionCookie(req: Request, res: Response, token: string): void {
  const isHttps =
    req.secure ||
    req.headers['x-forwarded-proto'] === 'https' ||
    process.env.NODE_ENV === 'production';

  const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000);
  // Use Secure; SameSite=None; Partitioned when served over HTTPS (iframe preview),
  // and HttpOnly; SameSite=Lax on plain local HTTP so localhost browsers persist cookies cleanly.
  const attrs = isHttps
    ? `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; Max-Age=${maxAgeSec}; HttpOnly; Secure; SameSite=None; Partitioned`
    : `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; Max-Age=${maxAgeSec}; HttpOnly; SameSite=Lax`;

  res.setHeader('Set-Cookie', attrs);
}

export function clearSessionCookie(req: Request, res: Response): void {
  const isHttps =
    req.secure ||
    req.headers['x-forwarded-proto'] === 'https' ||
    process.env.NODE_ENV === 'production';

  const attrs = isHttps
    ? `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`
    : `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`;

  res.setHeader('Set-Cookie', attrs);
}

export function attachSessionMiddleware(db: Database.Database) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const authHeader = req.headers.authorization;
    let token: string | undefined;

    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7).trim();
    } else {
      const cookies = parseCookies(req.headers.cookie);
      token = cookies[SESSION_COOKIE_NAME];
    }

    if (token) {
      const rec = getSession(token);
      if (rec) {
        // Verify user still exists in database
        const dbUser = db
          .prepare(`SELECT id, full_name, email, role FROM users WHERE id = ?`)
          .get(rec.user.id) as
          | { id: number; full_name: string; email: string; role: 'passenger' | 'admin' }
          | undefined;

        if (dbUser) {
          rec.user = {
            id: dbUser.id,
            fullName: dbUser.full_name,
            email: dbUser.email,
            role: dbUser.role,
          };
          req.session = rec;
          req.user = rec.user;
        } else {
          destroySession(token);
        }
      }
    }

    next();
  };
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  if (!req.user || !req.session) {
    res.status(401).json({ error: 'Please sign in to continue.' });
    return;
  }
  next();
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if (!req.user || !req.session) {
    res.status(401).json({ error: 'Administrator authentication required.' });
    return;
  }
  if (req.user.role !== 'admin') {
    res.status(403).json({ error: 'Administrator access is restricted to authorized accounts.' });
    return;
  }
  next();
}

export function csrfProtection(req: Request, res: Response, next: NextFunction): void {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    next();
    return;
  }

  // Verify Origin against Host/X-Forwarded-Host when Origin header is present
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string) || req.headers.host;
  if (origin && host) {
    try {
      const parsedOrigin = new URL(origin);
      const expectedHost = host.split(',')[0].trim();
      if (parsedOrigin.host !== expectedHost) {
        res.status(403).json({ error: 'Cross-origin request rejected.' });
        return;
      }
    } catch {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }
  }

  // Require custom header + valid CSRF token
  const requestedWith = req.headers['x-requested-with'];
  if (requestedWith !== 'XMLHttpRequest') {
    res.status(403).json({ error: 'Missing required security header.' });
    return;
  }

  const csrfHeader = (req.headers['x-csrf-token'] as string | undefined) ?? '';
  if (!csrfHeader) {
    res.status(403).json({ error: 'Missing CSRF token. Please refresh and try again.' });
    return;
  }

  if (req.session) {
    const a = Buffer.from(csrfHeader);
    const b = Buffer.from(req.session.csrfToken);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      res.status(403).json({ error: 'Invalid session CSRF token. Please refresh and try again.' });
      return;
    }
    next();
    return;
  }

  // Unauthenticated mutation (login, register, admin-setup): check anonymous CSRF token
  const exp = anonCsrfTokens.get(csrfHeader);
  if (!exp || Date.now() > exp) {
    res.status(403).json({ error: 'Expired or invalid CSRF token. Please refresh and try again.' });
    return;
  }

  next();
}
