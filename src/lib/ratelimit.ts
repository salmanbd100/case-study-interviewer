import { createHmac } from "node:crypto";
import type { Store } from "./store";

const MINUTE = 60;
const DAY = 86_400;

/** Counts one request, and reports which limit it exceeds, if any. */
export async function checkRateLimit(
  store: Store,
  id: string,
  limits: { perMinute: number; perDay: number },
): Promise<"ok" | "minute" | "day"> {
  if ((await store.add(`rate:minute:${id}`, 1, MINUTE)) > limits.perMinute) return "minute";
  if ((await store.add(`rate:day:${id}`, 1, DAY)) > limits.perDay) return "day";
  return "ok";
}

/** One visitor usually holds a whole IPv6 /64, so only that part identifies them. */
function network(ip: string) {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
  if (mapped) return mapped[1]!;
  if (!ip.includes(":")) return ip;

  const [head = "", tail] = ip.toLowerCase().split("::");
  const start = head ? head.split(":") : [];
  const end = tail ? tail.split(":") : [];
  const zeros = tail === undefined ? 0 : Math.max(0, 8 - start.length - end.length);
  const groups = [...start, ...Array<string>(zeros).fill("0"), ...end];
  return groups.slice(0, 4).map((group) => group.replace(/^0+(?=.)/, "")).join(":");
}

/**
 * A keyed hash of the caller's IP, so the address itself is never stored.
 * Vercel overwrites x-forwarded-for, so callers cannot choose it there. Check this before changing host.
 */
export function clientId(headers: Headers, secret: string) {
  const ip = headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  return createHmac("sha256", secret).update(network(ip)).digest("hex").slice(0, 32);
}
