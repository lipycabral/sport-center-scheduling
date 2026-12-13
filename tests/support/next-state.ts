export const state = { cookies: new Map<string, string>(), headers: new Map<string, string>() };

export function actAs(cookieHeader: string | null) {
  state.cookies.clear();
  if (!cookieHeader) return;
  for (const part of cookieHeader.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    state.cookies.set(name, rest.join("="));
  }
}

export function onHost(host: string) {
  state.headers.set("host", host);
}
