import 'dotenv/config';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { hashPassword } from '../src/modules/auth/password.js';

async function readSecret(prompt: string): Promise<string> {
  if (!process.stdin.isTTY) {
    throw new Error('Password provisioning requires an interactive terminal.');
  }

  process.stdout.write(prompt);
  process.stdin.setRawMode(true);
  process.stdin.resume();

  try {
    return await new Promise<string>((resolve, reject) => {
      let value = '';
      const onData = (chunk: Buffer) => {
        const input = chunk.toString('utf8');
        if (input === '\u0003') {
          process.stdin.off('data', onData);
          reject(new Error('Password entry cancelled.'));
          return;
        }
        if (input === '\r' || input === '\n') {
          process.stdin.off('data', onData);
          process.stdout.write('\n');
          resolve(value);
          return;
        }
        if (input === '\u007f' || input === '\b') {
          value = value.slice(0, -1);
          process.stdout.write('\b \b');
          return;
        }
        if (input.length === 1 && input >= ' ') {
          value += input;
          process.stdout.write('*');
        }
      };
      process.stdin.on('data', onData);
    });
  } finally {
    process.stdin.setRawMode(false);
    process.stdin.pause();
  }
}

async function main() {
  const args = process.argv.slice(2);
  const emailIndex = args.indexOf('--email');
  const email = emailIndex >= 0 ? args[emailIndex + 1]?.trim().toLowerCase() : '';
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Usage: npm run auth:set-password -- --email user@example.com');
  }

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL must be set to connect to the database.');
  }

  const prisma = new PrismaClient({
    adapter: new PrismaBetterSqlite3({ url: databaseUrl }),
  });

  try {
    const user = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (!user) {
      throw new Error(`No user exists with email ${email}.`);
    }

    const password = await readSecret('New password (minimum 5 characters): ');
    if (password.length < 5) {
      throw new Error('Password must be at least 5 characters long.');
    }
    const confirmation = await readSecret('Confirm new password: ');
    if (password !== confirmation) {
      throw new Error('Passwords do not match.');
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await hashPassword(password) },
    });
    await prisma.session.deleteMany({ where: { userId: user.id } });
    console.log(`Password updated for ${email}.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error('Could not set user password:', error);
  process.exitCode = 1;
});
