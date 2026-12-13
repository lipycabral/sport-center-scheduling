import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

export const render = async (page: Promise<ReactElement> | ReactElement) => renderToStaticMarkup(await page);

export async function redirectOf(run: Promise<unknown>) {
  try {
    await run;
  } catch (err) {
    const message = (err as Error).message;
    if (message.startsWith("REDIRECT:")) return message.slice("REDIRECT:".length);
    throw err;
  }
  throw new Error("expected a redirect");
}

export const form = (fields: Record<string, string | Blob>) => {
  const data = new FormData();
  for (const [k, v] of Object.entries(fields)) data.set(k, v);
  return data;
};
