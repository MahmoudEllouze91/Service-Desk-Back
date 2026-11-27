import { hashPassword, verifyPassword } from './password.js';

describe('password hashing', () => {
  it('verifies a password without storing its plaintext', async () => {
    const password = 'correct-horse-battery-staple';
    const hash = await hashPassword(password);

    expect(hash).toMatch(/^scrypt\$[0-9a-f]{32}\$[0-9a-f]{128}$/);
    await expect(verifyPassword(password, hash)).resolves.toBe(true);
    await expect(verifyPassword('different-password', hash)).resolves.toBe(
      false,
    );
  });

  it('rejects malformed password hashes', async () => {
    await expect(verifyPassword('some-password', 'not-a-hash')).resolves.toBe(
      false,
    );
  });
});
