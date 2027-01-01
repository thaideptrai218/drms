import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { APIError } from 'better-auth/api';
import { username } from 'better-auth/plugins';
import { eq } from 'drizzle-orm';
import type { Db } from '../db/client.ts';
import { accounts, sessions, users, verifications } from '../db/schema/index.ts';

const DAY = 24 * 60 * 60;

export interface AuthConfig {
  secret: string;
  /** Addresses people open the web app at. The first one is the official address. */
  webOrigins: string[];
}

interface AuthOptions extends AuthConfig {
  /** Receives failures Better Auth would otherwise replace with a vague error, such as a lost database. */
  onError: (error: Error) => void;
}

/**
 * Better Auth does the passwords, sessions and cookies. Its HTTP handler is deliberately not
 * mounted: our own routes call it, so nobody can sign up or edit a profile through its built-in paths.
 */
export function createAuth(db: Db, { secret, webOrigins, onError }: AuthOptions) {
  return betterAuth({
    secret,
    baseURL: webOrigins[0],
    trustedOrigins: webOrigins,
    telemetry: { enabled: false },
    logger: {
      level: 'error',
      // Texts are dropped because they may name a person; real errors go through the app's redaction.
      log: (_level, _message, ...details: unknown[]) => {
        for (const detail of details) if (detail instanceof Error) onError(detail);
      },
    },
    database: drizzleAdapter(db, {
      provider: 'pg',
      schema: { user: users, session: sessions, account: accounts, verification: verifications },
    }),
    emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 8, maxPasswordLength: 128 },
    plugins: [username()],
    user: {
      additionalFields: {
        orgId: { type: 'string', required: true, input: false },
        role: { type: 'string', required: true, input: false },
        disabledAt: { type: 'date', required: false, input: false },
      },
    },
    session: { expiresIn: 14 * DAY, updateAge: DAY },
    rateLimit: { enabled: false },
    advanced: {
      cookiePrefix: 'drms',
      database: { generateId: 'uuid' },
      ipAddress: { disableIpTracking: true },
      defaultCookieAttributes: { httpOnly: true, sameSite: 'lax' },
    },
    databaseHooks: {
      session: {
        create: {
          before: async (session) => {
            const [user] = await db
              .select({ disabledAt: users.disabledAt })
              .from(users)
              .where(eq(users.id, session.userId));
            if (!user || user.disabledAt) throw new APIError('FORBIDDEN', { code: 'ACCOUNT_LOCKED' });
          },
        },
      },
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;
