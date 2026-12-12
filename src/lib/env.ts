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
  STORAGE_DRIVER: z.enum(["local", "supabase"]).default("local"),
  SUPABASE_URL: z.string().url().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),
  SUPABASE_BUCKET: z.string().default("media"),
  CRON_SECRET: z.string().min(16).optional(),
  DOMAIN_PROVIDER: z.enum(["vercel", "fake"]).default("fake"),
  VERCEL_API_TOKEN: z.string().optional(),
  VERCEL_PROJECT_ID: z.string().optional(),
  VERCEL_TEAM_ID: z.string().optional(),
});

let cached: z.infer<typeof schema> | undefined;

export const env = () => (cached ??= schema.parse(process.env));
