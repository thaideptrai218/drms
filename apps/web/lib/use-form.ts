'use client';

import { type FormEvent, useState } from 'react';
import type { z } from 'zod';
import { ApiCallError, errorMessage } from './api-client';

interface FormOptions<Values, Schema extends z.ZodType> {
  /** What the person sees and edits, usually text. */
  initial: Values;
  schema: Schema;
  /** Turns the edited values into what `schema` checks. */
  toInput: (values: Values) => unknown;
  submit: (input: z.output<Schema>) => Promise<void>;
}

/** State of one form: values, one message per field, and the message for the whole form. */
export function useForm<Values extends object, Schema extends z.ZodType>(options: FormOptions<Values, Schema>) {
  const { initial, schema, toInput, submit } = options;
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState('');
  const [signedOut, setSignedOut] = useState(false);
  const [saving, setSaving] = useState(false);

  const set = <Key extends keyof Values & string>(key: Key, value: Values[Key]) => {
    setValues((current) => ({ ...current, [key]: value }));
    // The message was about the old text; the new text is checked on the next save.
    setErrors(({ [key]: _fixed, ...others }) => others);
  };

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setFailure('');
    const result = schema.safeParse(toInput(values));
    if (!result.success) {
      const found: Record<string, string> = {};
      for (const issue of result.error.issues) found[String(issue.path[0] ?? '')] ??= issue.message;
      setErrors(found);
      // Takes the person straight to the first field that needs fixing.
      const fields = [...event.currentTarget.elements] as HTMLInputElement[];
      fields.find((field) => field.name in found)?.focus();
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      await submit(result.data);
    } catch (error) {
      setFailure(errorMessage(error));
      setSignedOut(error instanceof ApiCallError && error.code === 'AUTH_REQUIRED');
      // Only after a failure: every form leaves the screen once saved, and a second tap until then would save twice.
      setSaving(false);
    }
  }

  /** Props for a text field. */
  const text = <Key extends keyof Values & string>(key: Key) => ({
    name: key,
    value: values[key] as string,
    error: errors[key],
    onValue: (value: string) => set(key, value as Values[Key]),
  });

  return { values, errors, set, text, form: { onSubmit, failure, signedOut, saving } };
}
