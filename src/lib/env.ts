import { z } from "zod";

const schema = z.object({
  ANTHROPIC_API_KEY: z.string().min(1, "ANTHROPIC_API_KEY is required"),
  /** Hard global cap on LLM tokens per UTC day (SPEC.md section 9). */
  DAILY_TOKEN_BUDGET: z.coerce.number().int().positive().default(300_000),
  RATE_LIMIT_PER_MIN: z.coerce.number().int().positive().default(10),
});

export type Env = z.infer<typeof schema>;

/** Validate environment variables once, with clear errors. Never log values. */
export function parseEnv(source: Record<string, string | undefined> = process.env): Env {
  return schema.parse(source);
}
