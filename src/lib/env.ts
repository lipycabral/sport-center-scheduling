import { z } from "zod";

const pem = z.string().min(1).transform((v) => v.replace(/\\n/g, "\n"));

const schema = z.object({
  DATABASE_URL: z.string().url(),
  DIRECT_URL: z.string().url().optional(),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  JWT_PRIVATE_KEY: pem,
  JWT_PUBLIC_KEY: pem,
  JWT_KEY_ID: z.string().default("k1"),
  APP_URL: z.string().url().default("http://localhost:3000"),
  EMAIL_TRANSPORT: z.enum(["log", "resend", "memory"]).default("log"),
  EMAIL_FROM: z.string().default("Sport Center <no-reply@localhost>"),
  RESEND_API_KEY: z.string().optional(),
});

let cached: z.infer<typeof schema> | undefined;

export const env = () => (cached ??= schema.parse(process.env));
