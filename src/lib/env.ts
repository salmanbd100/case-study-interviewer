import { z } from "zod";

const optional = <T extends z.ZodType>(type: T) => z.preprocess((value) => value || undefined, type.optional());

const schema = z
  .object({
    NODE_ENV: z.string().optional(),
    ANTHROPIC_API_KEY: z.string().min(1, "ANTHROPIC_API_KEY is required"),
    /** Hard global cap on LLM tokens per UTC day (SPEC.md section 9). Each question reserves over 20,000. */
    DAILY_TOKEN_BUDGET: z.coerce.number().int().positive().default(300_000),
    RATE_LIMIT_PER_MIN: z.coerce.number().int().positive().default(10),
    RATE_LIMIT_PER_DAY: z.coerce.number().int().positive().default(20),
    UPSTASH_REDIS_REST_URL: optional(z.url()),
    UPSTASH_REDIS_REST_TOKEN: optional(z.string()),
  })
  .transform(({ NODE_ENV, UPSTASH_REDIS_REST_URL: url, UPSTASH_REDIS_REST_TOKEN: token, ...env }, context) => {
    if (NODE_ENV === "production" || url || token) {
      const missing = (name: string) =>
        context.addIssue({ code: "custom", path: [name], message: `${name} is required` });
      if (!url) missing("UPSTASH_REDIS_REST_URL");
      if (!token) missing("UPSTASH_REDIS_REST_TOKEN");
    }
    return { ...env, redis: url && token ? { url, token } : undefined };
  });

export type Env = z.infer<typeof schema>;

/** Validate environment variables once, with clear errors. Never log values. */
export function parseEnv(source: Record<string, string | undefined> = process.env): Env {
  return schema.parse({
    ...source,
    // The Vercel Marketplace integration for Upstash sets the KV_ names.
    UPSTASH_REDIS_REST_URL: source.UPSTASH_REDIS_REST_URL || source.KV_REST_API_URL,
    UPSTASH_REDIS_REST_TOKEN: source.UPSTASH_REDIS_REST_TOKEN || source.KV_REST_API_TOKEN,
  });
}
