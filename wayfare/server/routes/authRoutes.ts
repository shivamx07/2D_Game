import { Router } from 'express';
import crypto from 'crypto';
import type Database from 'better-sqlite3';
import { hashPassword, verifyPassword } from '../database';
import {
  clearSessionCookie,
  createAnonCsrfToken,
  createSession,
  destroySession,
  setSessionCookie,
} from '../security';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function getConfiguredAdminCredentials(): { email: string; passcode: string | null } {
  const email = (process.env.ADMIN_EMAIL || 'admin@wayfare.in').trim().toLowerCase();
  const passcode = (process.env.ADMIN_PASSCODE || '').trim();
  return { email, passcode: passcode.length > 0 ? passcode : null };
}

function hasClaimedAdmin(db: Database.Database): boolean {
  const row = db.prepare(`SELECT id FROM users WHERE role = 'admin' LIMIT 1`).get();
  return Boolean(row);
}

function safeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function createAuthRouter(db: Database.Database): Router {
  const router = Router();

  // Returns current authenticated user, CSRF token, and whether admin setup is needed
  router.get('/session', (req, res) => {
    const { passcode } = getConfiguredAdminCredentials();
    const adminConfigured = Boolean(passcode) || hasClaimedAdmin(db);

    if (req.user && req.session) {
      res.json({
        user: req.user,
        csrfToken: req.session.csrfToken,
        adminConfigured,
        adminEmailHint: getConfiguredAdminCredentials().email,
      });
      return;
    }

    res.json({
      user: null,
      csrfToken: createAnonCsrfToken(),
      adminConfigured,
      adminEmailHint: getConfiguredAdminCredentials().email,
    });
  });

  // Passenger registration ONLY (never allows creating admin accounts)
  router.post('/register', (req, res) => {
    const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const confirmPassword =
      typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

    if (fullName.length < 2 || fullName.length > 80) {
      res.status(400).json({ error: 'Please enter your full name (2–80 characters).' });
      return;
    }
    if (!EMAIL_RE.test(email) || email.length > 120) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Password must be at least 8 characters long.' });
      return;
    }
    if (password !== confirmPassword) {
      res.status(400).json({ error: 'Passwords do not match.' });
      return;
    }

    const existing = db.prepare(`SELECT id FROM users WHERE LOWER(email) = LOWER(?)`).get(email);
    if (existing) {
      res.status(409).json({ error: 'An account with this email address already exists.' });
      return;
    }

    const passwordHash = hashPassword(password);
    const result = db
      .prepare(
        `INSERT INTO users (full_name, email, password_hash, role) VALUES (?, ?, ?, 'passenger')`,
      )
      .run(fullName, email, passwordHash);

    const user = {
      id: Number(result.lastInsertRowid),
      fullName,
      email,
      role: 'passenger' as const,
    };

    const session = createSession(user);
    setSessionCookie(req, res, session.token);

    res.status(201).json({
      user,
      token: session.token,
      csrfToken: session.csrfToken,
    });
  });

  // Login for both passengers and administrators
  router.post('/login', (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!EMAIL_RE.test(email) || !password) {
      res.status(400).json({ error: 'Please enter your email address and password.' });
      return;
    }

    // Check configured server-side env admin passcode override first
    const envAdmin = getConfiguredAdminCredentials();
    if (envAdmin.passcode && email === envAdmin.email) {
      if (!safeEqualStrings(password, envAdmin.passcode)) {
        res.status(401).json({ error: 'Invalid email address or password.' });
        return;
      }

      // Ensure an admin user row exists in DB for relational integrity
      let adminRow = db
        .prepare(`SELECT id, full_name, email, role FROM users WHERE LOWER(email) = LOWER(?)`)
        .get(envAdmin.email) as
        | { id: number; full_name: string; email: string; role: 'passenger' | 'admin' }
        | undefined;

      if (!adminRow) {
        const ins = db
          .prepare(
            `INSERT INTO users (full_name, email, password_hash, role) VALUES (?, ?, ?, 'admin')`,
          )
          .run('Wayfare Administrator', envAdmin.email, hashPassword(envAdmin.passcode));
        adminRow = {
          id: Number(ins.lastInsertRowid),
          full_name: 'Wayfare Administrator',
          email: envAdmin.email,
          role: 'admin',
        };
      } else if (adminRow.role !== 'admin') {
        db.prepare(`UPDATE users SET role = 'admin' WHERE id = ?`).run(adminRow.id);
        adminRow.role = 'admin';
      }

      const user = {
        id: adminRow.id,
        fullName: adminRow.full_name,
        email: adminRow.email,
        role: 'admin' as const,
      };
      const session = createSession(user);
      setSessionCookie(req, res, session.token);

      res.json({
        user,
        token: session.token,
        csrfToken: session.csrfToken,
      });
      return;
    }

    const row = db
      .prepare(`SELECT id, full_name, email, password_hash, role FROM users WHERE LOWER(email) = LOWER(?)`)
      .get(email) as
      | {
          id: number;
          full_name: string;
          email: string;
          password_hash: string;
          role: 'passenger' | 'admin';
        }
      | undefined;

    if (!row || !verifyPassword(password, row.password_hash)) {
      res.status(401).json({ error: 'Invalid email address or password.' });
      return;
    }

    const user = {
      id: row.id,
      fullName: row.full_name,
      email: row.email,
      role: row.role,
    };

    const session = createSession(user);
    setSessionCookie(req, res, session.token);

    res.json({
      user,
      token: session.token,
      csrfToken: session.csrfToken,
    });
  });

  // One-time atomic first-run administrator claim route (locks permanently once claimed or if ADMIN_PASSCODE env is set)
  router.post('/admin-setup', (req, res) => {
    const envAdmin = getConfiguredAdminCredentials();
    if (envAdmin.passcode) {
      res
        .status(403)
        .json({ error: 'Administrator credentials are already managed via server environment.' });
      return;
    }

    const fullName =
      typeof req.body?.fullName === 'string' && req.body.fullName.trim().length >= 2
        ? req.body.fullName.trim()
        : 'Wayfare Administrator';
    const email =
      typeof req.body?.email === 'string'
        ? req.body.email.trim().toLowerCase()
        : envAdmin.email;
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const confirmPassword =
      typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

    if (!EMAIL_RE.test(email) || email.length > 120) {
      res.status(400).json({ error: 'Please provide a valid administrator email address.' });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Administrator password must be at least 8 characters.' });
      return;
    }
    if (password !== confirmPassword) {
      res.status(400).json({ error: 'Passwords do not match.' });
      return;
    }

    const claimTx = db.transaction(() => {
      if (hasClaimedAdmin(db)) {
        return null;
      }
      const existingEmail = db
        .prepare(`SELECT id FROM users WHERE LOWER(email) = LOWER(?)`)
        .get(email);
      if (existingEmail) {
        return 'EMAIL_TAKEN' as const;
      }
      const resInsert = db
        .prepare(
          `INSERT INTO users (full_name, email, password_hash, role) VALUES (?, ?, ?, 'admin')`,
        )
        .run(fullName, email, hashPassword(password));
      db.prepare(
        `
        INSERT INTO app_meta (key, value) VALUES ('admin_claimed_at', datetime('now'))
        ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')
      `,
      ).run();
      return Number(resInsert.lastInsertRowid);
    });

    const outcome = claimTx.immediate();
    if (outcome === null) {
      res.status(403).json({
        error: 'An administrator account has already been configured. Please sign in.',
      });
      return;
    }
    if (outcome === 'EMAIL_TAKEN') {
      res.status(409).json({
        error: 'That email is already registered as a passenger account. Choose a dedicated admin email.',
      });
      return;
    }

    const user = {
      id: outcome,
      fullName,
      email,
      role: 'admin' as const,
    };
    const session = createSession(user);
    setSessionCookie(req, res, session.token);

    res.status(201).json({
      user,
      token: session.token,
      csrfToken: session.csrfToken,
    });
  });

  router.post('/logout', (req, res) => {
    if (req.session) {
      destroySession(req.session.token);
    }
    clearSessionCookie(req, res);
    res.json({ ok: true, csrfToken: createAnonCsrfToken() });
  });

  return router;
}
