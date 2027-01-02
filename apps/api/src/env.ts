import { z } from 'zod';

const DEV_SECRET = 'local-development-only-not-used-in-production';
const DEV_ORIGIN = 'http://localhost:3000';

/** An empty line copied from .env.example counts as not set. */
const blankIsMissing = <T extends z.ZodType>(schema: T) => z.preprocess((value) => value || undefined, schema);

const originList = z
  .string()
  .transform((value) => value.split(',').map((item) => item.trim().replace(/\/$/, '')).filter(Boolean))
  .pipe(z.array(z.url()).nonempty());

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(4000),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
    DATABASE_URL: z
      .string()
      .optional()
      .transform((value) => value || undefined),
    /** Signs the session cookies. Changing it signs everyone out. */
    BETTER_AUTH_SECRET: blankIsMissing(z.string().min(32, 'needs at least 32 characters').default(DEV_SECRET)),
    /** Addresses of the web app, separated by commas, the official one first. */
    WEB_ORIGIN: blankIsMissing(originList.default([DEV_ORIGIN])),
    /** The services key, not the one for the map. Without any key routes are ordered by hand. */
    VIETMAP_API_KEY: blankIsMissing(z.string().optional()),
    /** Limited to the Routes API in Google Cloud. Only used without a VIETMAP key. */
    GOOGLE_MAPS_SERVER_KEY: blankIsMissing(z.string().optional()),
  })
  .refine((env) => env.NODE_ENV !== 'production' || env.DATABASE_URL, {
    path: ['DATABASE_URL'],
    message: 'is required in production',
  })
  .refine((env) => env.NODE_ENV !== 'production' || env.BETTER_AUTH_SECRET !== DEV_SECRET, {
    path: ['BETTER_AUTH_SECRET'],
    message: 'is required in production',
  })
  .refine((env) => env.NODE_ENV !== 'production' || env.WEB_ORIGIN[0] !== DEV_ORIGIN, {
    path: ['WEB_ORIGIN'],
    message: 'is required in production',
  });

export type Env = z.infer<typeof envSchema>;

/** Names the broken variables without printing their values, which may be secrets. */
export function readEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = envSchema.safeParse(source);
  if (result.success) return result.data;
  const problems = result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
  throw new Error(`Invalid environment. ${problems.join('; ')}`);
}

/** For command line tools, which do not need the web settings. */
export const readDatabaseUrl = (source: NodeJS.ProcessEnv = process.env) => source.DATABASE_URL || undefined;
