import { env } from "@/lib/env";

export const platformHost = () => new URL(env().APP_URL).host;
export const isPlatformHost = (host: string | null | undefined) => !!host && host.toLowerCase() === platformHost();
