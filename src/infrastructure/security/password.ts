import argon2 from "argon2";

export const hashPassword = (password: string) => argon2.hash(password, { type: argon2.argon2id });

const DUMMY = hashPassword("dummy-password-for-timing");

export async function verifyPassword(hash: string | null | undefined, password: string): Promise<boolean> {
  if (!hash) {
    await argon2.verify(await DUMMY, password);
    return false;
  }
  return argon2.verify(hash, password).catch(() => false);
}
