import { generateKeyPairSync } from "node:crypto";

const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
const quote = process.argv.includes("--raw") ? "" : '"';
const flat = (pem: string) => pem.trim().replace(/\n/g, "\\n");
console.log(`JWT_PRIVATE_KEY=${quote}${flat(privateKey.export({ type: "pkcs8", format: "pem" }) as string)}${quote}`);
console.log(`JWT_PUBLIC_KEY=${quote}${flat(publicKey.export({ type: "spki", format: "pem" }) as string)}${quote}`);
console.log("JWT_KEY_ID=k1");
