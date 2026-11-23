import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import type { UserRole } from '@/types/karta';
import { isUserRole } from '@/lib/validation';

const SESSION_COOKIE_NAME = 'karta_session';
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

export interface SessionPayload {
  userId: string;
  role: UserRole;
}

interface RawSessionPayload {
  userId?: string;
  role?: string;
}

function getSessionSecret(): string {
  return (
    process.env.SESSION_SECRET ??
    'karta-topicos-dev-session-secret-change-in-production'
  );
}

function signPayload(encodedPayload: string): string {
  return crypto
    .createHmac('sha256', getSessionSecret())
    .update(encodedPayload)
    .digest('base64url');
}

function encodeSession(payload: SessionPayload): string {
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url',
  );
  const signature = signPayload(encodedPayload);
  return `${encodedPayload}.${signature}`;
}

function decodeSession(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) {
    return null;
  }

  const [encodedPayload, providedSignature] = parts;
  if (!encodedPayload || !providedSignature) {
    return null;
  }

  const expectedSignature = signPayload(encodedPayload);
  const providedBuf = Buffer.from(providedSignature, 'utf8');
  const expectedBuf = Buffer.from(expectedSignature, 'utf8');

  if (
    providedBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(providedBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const jsonString = Buffer.from(encodedPayload, 'base64url').toString('utf8');
    const parsed: RawSessionPayload | null = JSON.parse(jsonString);
    if (
      parsed !== null &&
      typeof parsed === 'object' &&
      typeof parsed.userId === 'string' &&
      parsed.userId.length > 0 &&
      isUserRole(parsed.role)
    ) {
      return {
        userId: parsed.userId,
        role: parsed.role,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export async function setSessionCookie(
  userId: string,
  role: UserRole,
): Promise<void> {
  const cookieStore = await cookies();
  const token = encodeSession({ userId, role });
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
}

export async function getSessionPayload(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken) {
    return null;
  }
  return decodeSession(rawToken);
}
