import type { Role, User } from '@drms/shared';
import { hashPassword } from 'better-auth/crypto';
import { and, asc, eq, isNull } from 'drizzle-orm';
import { nextVersion, takeTurns } from '../db/save-guard.ts';
import { accounts, sessions, users } from '../db/schema/index.ts';
import { explainDuplicates } from '../db/unique-violation.ts';
import { changedFields, writeAudit } from '../db/write-audit.ts';
import { ApiError } from '../http/api-error.ts';
import type { Actor, Tx } from './with-actor.ts';

type UserRow = typeof users.$inferSelect;
type Author = Pick<Actor, 'orgId'> & { id: string | null };

const toUser = (row: UserRow): User => ({
  id: row.id,
  username: row.username,
  name: row.name,
  role: row.role,
  active: !row.disabledAt,
  version: row.version,
});

export async function listUsers(tx: Tx, actor: Actor) {
  const rows = await tx.select().from(users).where(eq(users.orgId, actor.orgId)).orderBy(asc(users.name));
  return rows.map(toUser);
}

interface NewUser {
  username: string;
  name: string;
  role: Role;
  password: string;
}

export async function createUser(tx: Tx, author: Author, { password, ...input }: NewUser) {
  const row = await explainDuplicates(
    { users_username_unique: 'Tên đăng nhập này đã có người dùng. Chọn tên khác.' },
    async () => {
      const values = { ...input, orgId: author.orgId, email: `${input.username}@users.invalid` };
      return (await tx.insert(users).values(values).returning())[0]!;
    },
  );
  await tx.insert(accounts).values({
    userId: row.id,
    accountId: row.id,
    providerId: 'credential',
    password: await hashPassword(password),
  });
  await writeAudit(tx, author, { action: 'create', entityType: 'user', entityId: row.id, detail: { role: row.role } });
  return toUser(row);
}

/** Locked until the transaction ends, so the audit entry always describes the real change. */
async function lockUser(tx: Tx, actor: Actor, id: string) {
  const [row] = await tx
    .select()
    .from(users)
    .where(and(eq(users.id, id), eq(users.orgId, actor.orgId)))
    .for('no key update');
  if (!row) throw new ApiError('NOT_FOUND', 'Không tìm thấy tài khoản này.');
  return row;
}

export async function updateUser(tx: Tx, actor: Actor, id: string, input: Omit<User, 'id' | 'username'>) {
  // One change at a time per organization: two admins locking each other must not leave it without any.
  await takeTurns(tx, actor.orgId);
  const before = await lockUser(tx, actor, id);
  const version = nextVersion(before, input.version);
  const wasActive = !before.disabledAt;
  if (id === actor.id && (!input.active || input.role !== before.role)) {
    throw new ApiError('FORBIDDEN', 'Không thể tự khóa hoặc đổi vai trò của chính mình. Nhờ quản trị khác làm.');
  }
  const [row] = await tx
    .update(users)
    .set({
      name: input.name,
      role: input.role,
      version,
      disabledAt: input.active ? null : (before.disabledAt ?? new Date()),
      updatedAt: new Date(),
    })
    .where(eq(users.id, id))
    .returning();
  const admins = await tx
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.orgId, actor.orgId), eq(users.role, 'admin'), isNull(users.disabledAt)))
    .limit(1);
  if (!admins.length) throw new ApiError('FORBIDDEN', 'Phải còn ít nhất một quản trị đang hoạt động.');

  const entity = { entityType: 'user', entityId: id } as const;
  if (!input.active) await tx.delete(sessions).where(eq(sessions.userId, id));
  if (wasActive !== input.active) await writeAudit(tx, actor, { ...entity, action: input.active ? 'unlock' : 'lock' });
  if (before.role !== input.role) {
    await writeAudit(tx, actor, { ...entity, action: 'change-role', detail: { from: before.role, to: input.role } });
  }
  const fields = changedFields({ name: before.name }, { name: input.name });
  if (fields.length) await writeAudit(tx, actor, { ...entity, action: 'update', detail: { fields } });
  return toUser(row!);
}

/** Signs the person out everywhere: the old password may be known to someone else. */
export async function resetPassword(tx: Tx, actor: Actor, id: string, newPassword: string) {
  // Slow on purpose, so it happens before the row is locked.
  const password = await hashPassword(newPassword);
  await lockUser(tx, actor, id);
  await tx
    .update(accounts)
    .set({ password, updatedAt: new Date() })
    .where(and(eq(accounts.userId, id), eq(accounts.providerId, 'credential')));
  await tx.delete(sessions).where(eq(sessions.userId, id));
  await writeAudit(tx, actor, { action: 'reset-password', entityType: 'user', entityId: id });
}
