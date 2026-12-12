import { env } from "@/lib/env";
import { conflict } from "@/shared/errors/app-error";

export type DomainInfo = {
  verified: boolean;
  misconfigured: boolean;
  verification: { type: string; domain: string; value: string }[];
};

export interface DomainProvider {
  add(domain: string): Promise<DomainInfo>;
  status(domain: string): Promise<DomainInfo>;
  remove(domain: string): Promise<void>;
}

const API = "https://api.vercel.com";

class VercelDomains implements DomainProvider {
  private url(path: string) {
    const { VERCEL_TEAM_ID } = env();
    return `${API}${path}${VERCEL_TEAM_ID ? `?teamId=${VERCEL_TEAM_ID}` : ""}`;
  }

  private async call(method: string, path: string, body?: unknown) {
    const { VERCEL_API_TOKEN } = env();
    const res = await fetch(this.url(path), {
      method,
      headers: { Authorization: `Bearer ${VERCEL_API_TOKEN}`, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown> & { error?: { code?: string } };
    return { res, json };
  }

  private project() {
    return `/v9/projects/${env().VERCEL_PROJECT_ID}/domains`;
  }

  private async info(domain: string, base: Record<string, unknown>): Promise<DomainInfo> {
    let verified = base.verified === true;
    let verification = (base.verification as DomainInfo["verification"] | undefined) ?? [];
    if (!verified) {
      const v = await this.call("POST", `${this.project()}/${domain}/verify`);
      if (v.res.ok) {
        verified = v.json.verified === true;
        verification = (v.json.verification as DomainInfo["verification"] | undefined) ?? verification;
      }
    }
    const cfg = await this.call("GET", `/v6/domains/${domain}/config`);
    if (!cfg.res.ok) throw new Error(`vercel domain config responded ${cfg.res.status}`);
    return { verified, misconfigured: cfg.json.misconfigured === true, verification };
  }

  async add(domain: string) {
    const { res, json } = await this.call("POST", `/v10/projects/${env().VERCEL_PROJECT_ID}/domains`, { name: domain });
    if (res.status === 409) throw conflict("Domain unavailable");
    if (!res.ok) throw new Error(`vercel add domain responded ${res.status}`);
    return this.info(domain, json);
  }

  async status(domain: string) {
    const { res, json } = await this.call("GET", `${this.project()}/${domain}`);
    if (!res.ok) throw new Error(`vercel get domain responded ${res.status}`);
    return this.info(domain, json);
  }

  async remove(domain: string) {
    const { res } = await this.call("DELETE", `${this.project()}/${domain}`);
    if (!res.ok && res.status !== 404) throw new Error(`vercel remove domain responded ${res.status}`);
  }
}

class FakeDomains implements DomainProvider {
  async add() {
    return { verified: false, misconfigured: false, verification: [] };
  }
  async status() {
    return { verified: true, misconfigured: false, verification: [] };
  }
  async remove() {}
}

export const domainProvider = (): DomainProvider => (env().DOMAIN_PROVIDER === "vercel" ? new VercelDomains() : new FakeDomains());
