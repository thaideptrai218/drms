import { createUserSchema } from '@drms/shared';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { connectDb } from '../db/client.ts';
import { organizations, users } from '../db/schema/index.ts';
import { readDatabaseUrl } from '../env.ts';
import { createUser } from './user-accounts.ts';

/** Asks for the password on the keyboard so it never lands in a file or the shell history. */
let hidden = false;
const output = new Writable({
  write(chunk, _encoding, done) {
    if (!hidden) process.stdout.write(chunk);
    done();
  },
});
const prompt = createInterface({ input: process.stdin, output, terminal: process.stdin.isTTY });
const lines = prompt[Symbol.asyncIterator]();
const ask = async (question: string, secret = false) => {
  prompt.setPrompt(question);
  // Piped input may already have ended while its lines are still waiting to be read.
  if (process.stdin.isTTY) prompt.prompt();
  else process.stdout.write(question);
  hidden = secret;
  const { value } = await lines.next();
  hidden = false;
  if (secret) process.stdout.write('\n');
  if (value === undefined) throw new Error('Đã dừng, chưa tạo tài khoản.');
  return value;
};

const url = readDatabaseUrl();
console.log(`Database: ${url ? new URL(url).hostname : 'trên máy này (chưa đặt DATABASE_URL)'}`);
const handle = connectDb(url, (error) => console.error(error.message));
try {
  await handle.migrate();
  if ((await handle.db.select({ id: users.id }).from(users).limit(1)).length) {
    throw new Error('Đã có tài khoản. Tạo thêm trong app, mục Cài đặt, Tài khoản.');
  }
  const input = createUserSchema.safeParse({
    username: await ask('Tên đăng nhập: '),
    name: await ask('Họ tên: '),
    password: await ask('Mật khẩu (không hiện khi gõ): ', true),
    role: 'admin',
  });
  if (!input.success) throw new Error(input.error.issues.map((issue) => issue.message).join('\n'));
  if ((await ask('Gõ lại mật khẩu: ', true)) !== input.data.password) throw new Error('Hai lần gõ mật khẩu không giống nhau.');

  await handle.db.transaction(async (tx) => {
    const [existing] = await tx.select().from(organizations).limit(1);
    const org = existing ?? (await tx.insert(organizations).values({ name: 'DNA Hoàng Nguyên' }).returning())[0]!;
    await createUser(tx, { id: null, orgId: org.id }, input.data);
  });
  console.log(`Đã tạo quản trị "${input.data.username}".`);
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
} finally {
  prompt.close();
  await handle.close();
}
