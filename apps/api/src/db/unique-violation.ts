import { ApiError } from '../http/api-error.ts';

/** Turns a broken unique constraint into an answer the user understands; the database stays the judge. */
export async function explainDuplicates<T>(messages: Record<string, string>, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    const cause = ((error as Error).cause ?? error) as { code?: string; constraint?: string };
    const message = cause.code === '23505' && cause.constraint && messages[cause.constraint];
    if (message) throw new ApiError('DUPLICATE', message, { cause: error });
    throw error;
  }
}
