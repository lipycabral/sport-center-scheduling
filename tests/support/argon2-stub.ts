export const argon2id = 2;
const hash = async (password: string) => `stub$${password}`;
const verify = async (digest: string, password: string) => digest === `stub$${password}`;
const stub = { argon2id, hash, verify };
export default stub;
