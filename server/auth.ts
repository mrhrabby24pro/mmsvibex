import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';

interface StoredAdminRecord {
  username: string;
  salt: string;
  passwordHash: string;
  createdAt: string;
}

const LOCAL_ADMIN_FILE = path.resolve(process.cwd(), 'data', 'admin.json');
const TMP_ADMIN_FILE = '/tmp/mmsvibex-admin.json';

// Per-process fallback signing key if SESSION_SECRET env var is unset
const EPHEMERAL_SIGNING_SECRET = crypto.randomBytes(32).toString('hex');

let cachedAdminRecord: StoredAdminRecord | null | undefined = undefined;

function getSigningSecret(): string {
  const envSecret = process.env.SESSION_SECRET?.trim();
  return envSecret && envSecret.length >= 16 ? envSecret : EPHEMERAL_SIGNING_SECRET;
}

function resolveAdminStorePath(): string {
  if (process.env.VERCEL || process.env.VERCEL_ENV) {
    return TMP_ADMIN_FILE;
  }
  return LOCAL_ADMIN_FILE;
}

function readStoredAdmin(): StoredAdminRecord | null {
  if (cachedAdminRecord !== undefined) {
    return cachedAdminRecord;
  }

  for (const filePath of [resolveAdminStorePath(), LOCAL_ADMIN_FILE, TMP_ADMIN_FILE]) {
    try {
      if (fs.existsSync(filePath)) {
        const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as StoredAdminRecord;
        if (parsed && parsed.username && parsed.salt && parsed.passwordHash) {
          cachedAdminRecord = parsed;
          return parsed;
        }
      }
    } catch {
      // Try next path
    }
  }

  cachedAdminRecord = null;
  return null;
}

function writeStoredAdmin(record: StoredAdminRecord): void {
  cachedAdminRecord = record;
  const targetPath = resolveAdminStorePath();
  try {
    const dir = path.dirname(targetPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(targetPath, JSON.stringify(record, null, 2), 'utf-8');
  } catch {
    try {
      fs.writeFileSync(TMP_ADMIN_FILE, JSON.stringify(record, null, 2), 'utf-8');
    } catch {
      // In-memory record remains active
    }
  }
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function timingSafeCompareText(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function getAdminConfigStatus(): {
  configured: boolean;
  envManaged: boolean;
} {
  const envPass = process.env.ADMIN_PASSWORD?.trim();
  if (envPass) {
    return { configured: true, envManaged: true };
  }
  const stored = readStoredAdmin();
  return { configured: Boolean(stored), envManaged: false };
}

export function claimInitialAdmin(
  usernameRaw: string,
  passwordRaw: string
): { token?: string; username?: string; error?: string } {
  const status = getAdminConfigStatus();
  if (status.configured) {
    return { error: 'Admin account is already configured. Please sign in.' };
  }

  const username = usernameRaw.trim();
  const password = passwordRaw;

  if (username.length < 3 || username.length > 64) {
    return { error: 'Username must be between 3 and 64 characters.' };
  }
  if (password.length < 8 || password.length > 128) {
    return { error: 'Password must be at least 8 characters.' };
  }

  const salt = crypto.randomBytes(16).toString('hex');
  const passwordHash = hashPassword(password, salt);

  writeStoredAdmin({
    username,
    salt,
    passwordHash,
    createdAt: new Date().toISOString(),
  });

  const token = issueAdminToken(username);
  return { token, username };
}

export function verifyAdminCredentials(
  usernameRaw: string,
  passwordRaw: string
): { token?: string; username?: string; error?: string } {
  const username = usernameRaw.trim();
  const password = passwordRaw;

  if (!username || !password) {
    return { error: 'Username and password are required.' };
  }

  // Env variables always override any stored fallback hash
  const envPass = process.env.ADMIN_PASSWORD?.trim();
  if (envPass) {
    const envUser = process.env.ADMIN_USERNAME?.trim() || 'admin';
    const userOk = timingSafeCompareText(username, envUser);
    const passOk = timingSafeCompareText(password, envPass);
    if (!userOk || !passOk) {
      return { error: 'Invalid admin username or password.' };
    }
    return { token: issueAdminToken(envUser), username: envUser };
  }

  const stored = readStoredAdmin();
  if (!stored) {
    return { error: 'Admin account is not set up yet. Complete first-run setup first.' };
  }

  const userOk = timingSafeCompareText(username, stored.username);
  const candidateHash = hashPassword(password, stored.salt);
  const passOk = crypto.timingSafeEqual(
    Buffer.from(candidateHash, 'hex'),
    Buffer.from(stored.passwordHash, 'hex')
  );

  if (!userOk || !passOk) {
    return { error: 'Invalid admin username or password.' };
  }

  return { token: issueAdminToken(stored.username), username: stored.username };
}

interface TokenPayload {
  sub: string;
  role: 'admin';
  exp: number;
}

export function issueAdminToken(username: string): string {
  const payload: TokenPayload = {
    sub: username,
    role: 'admin',
    exp: Date.now() + 1000 * 60 * 60 * 12, // 12 hours
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${sig}`;
}

export function verifyAdminToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, sig] = parts;
  if (!encodedPayload || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encodedPayload)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf-8')
    ) as TokenPayload;
    if (parsed.role !== 'admin' || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export interface AuthenticatedRequest extends Request {
  adminUser?: string;
}

export function requireAdminAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const payload = verifyAdminToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Invalid or expired admin session. Please sign in again.' });
    return;
  }
  req.adminUser = payload.sub;
  next();
}
