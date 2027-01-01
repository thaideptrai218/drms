import { z } from 'zod';

/** One role per person. Admin can do everything the warehouse can, so nobody needs two. */
export const ROLES = ['admin', 'warehouse', 'driver'] as const;
export const roleSchema = z.enum(ROLES);
export type Role = z.infer<typeof roleSchema>;

export const ROLE_LABEL: Record<Role, string> = { admin: 'Quản trị', warehouse: 'Kho', driver: 'Tài xế' };
