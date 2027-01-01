import { z } from 'zod';

/**
 * Goes up with every change. A form sends back the version it was opened with, so saving
 * an old form is refused instead of undoing what someone else changed meanwhile.
 */
export const versionedSchema = z.object({ version: z.int().positive() });
