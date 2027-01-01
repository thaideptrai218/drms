import { z } from 'zod';
import { roleSchema } from './roles.ts';
import { versionedSchema } from './version.ts';

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9._]{3,30}$/, 'Tên đăng nhập gồm 3 đến 30 chữ không dấu, số, dấu chấm hoặc gạch dưới.');

export const passwordSchema = z
  .string()
  .min(8, 'Mật khẩu cần ít nhất 8 ký tự.')
  .max(128, 'Mật khẩu dài tối đa 128 ký tự.');

const personNameSchema = z.string().trim().min(1, 'Nhập họ tên.').max(100, 'Họ tên dài tối đa 100 ký tự.');

/** Loose on purpose: a wrong format gets the same answer as a wrong password. */
export const signInSchema = z.object({
  username: z.string().trim().toLowerCase().min(1, 'Nhập tên đăng nhập.').max(100),
  password: z.string().min(1, 'Nhập mật khẩu.').max(128),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Nhập mật khẩu đang dùng.').max(128),
  newPassword: passwordSchema,
});

export const userSchema = z.object({
  id: z.uuid(),
  username: z.string(),
  name: z.string(),
  role: roleSchema,
  active: z.boolean(),
  ...versionedSchema.shape,
});
export type User = z.infer<typeof userSchema>;

export const createUserSchema = z.object({
  username: usernameSchema,
  name: personNameSchema,
  role: roleSchema,
  password: passwordSchema,
});

export const updateUserSchema = z.object({
  name: personNameSchema,
  role: roleSchema,
  active: z.boolean(),
  ...versionedSchema.shape,
});
export const resetPasswordSchema = z.object({ newPassword: passwordSchema });
