import { importPKCS8, importSPKI, jwtVerify, SignJWT } from "jose";
import { env } from "@/lib/env";

export const ACCESS_TTL_SECONDS = 15 * 60;
export const REFRESH_TTL_SECONDS = 7 * 24 * 60 * 60;

const ALG = "ES256";
const ISSUER = "sport-center";

export type TokenType = "access" | "refresh";
export type TokenPayload = { sub: string; typ: TokenType; tid: string | null; plat: boolean; fam?: string; jti?: string };

let keys: Promise<{ priv: CryptoKey; pub: CryptoKey }> | undefined;
const loadKeys = () =>
  (keys ??= Promise.all([importPKCS8(env().JWT_PRIVATE_KEY, ALG), importSPKI(env().JWT_PUBLIC_KEY, ALG)]).then(
    ([priv, pub]) => ({ priv, pub }),
  ));

export async function signToken(
  payload: Omit<TokenPayload, "typ">,
  typ: TokenType,
  now = new Date(),
): Promise<string> {
  const { priv } = await loadKeys();
  const iat = Math.floor(now.getTime() / 1000);
  return new SignJWT({ ...payload, typ })
    .setProtectedHeader({ alg: ALG, kid: env().JWT_KEY_ID })
    .setIssuer(ISSUER)
    .setIssuedAt(iat)
    .setExpirationTime(iat + (typ === "access" ? ACCESS_TTL_SECONDS : REFRESH_TTL_SECONDS))
    .sign(priv);
}

export async function verifyToken(token: string, typ: TokenType, now = new Date()): Promise<TokenPayload | null> {
  try {
    const { pub } = await loadKeys();
    const { payload } = await jwtVerify(token, pub, { issuer: ISSUER, algorithms: [ALG], currentDate: now });
    return payload.typ === typ ? (payload as unknown as TokenPayload) : null;
  } catch {
    return null;
  }
}
