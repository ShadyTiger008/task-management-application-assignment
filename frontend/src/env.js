// 1. We import createEnv from T3-OSS Env, which helps us ensure our app won't boot if we forgot to set up correct environment variables.
import { createEnv } from "@t3-oss/env-nextjs";
// 2. We import Zod to define data validation rules for our environment variables.
import { z } from "zod";

// 3. We define and validate our configuration (environment) variables.
export const env = createEnv({
  /**
   * 4. Server-side environment variables schema.
   * These variables are ONLY available on the Node.js server (never leaked to client browser).
   */
  server: {
    NODE_ENV: z.enum(["development", "test", "production"]),
  },

  /**
   * 5. Client-side environment variables schema.
   * To share variables with the user's browser, Next.js requires them to be prefixed with `NEXT_PUBLIC_`.
   */
  client: {
    // Validate that our API URL is a valid URL string. Defaults to localhost:3001 if not set.
    NEXT_PUBLIC_API_URL: z.string().url().default("http://localhost:3001"),
  },

  /**
   * 6. Next.js cannot read `process.env` dynamically as a regular object on the client side,
   * so we must manually map (destructure) them here so Next.js can replace them at compile time.
   */
  runtimeEnv: {
    NODE_ENV: process.env.NODE_ENV,
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL,
  },
  /**
   * 7. If SKIP_ENV_VALIDATION environment variable is set to true, we skip this check.
   * Extremely useful during build steps (like Docker builds) where actual variables aren't needed yet.
   */
  skipValidation: !!process.env.SKIP_ENV_VALIDATION,
  /**
   * 8. Treats empty environment variables (e.g. NEXT_PUBLIC_API_URL="") as if they don't exist at all,
   * rather than passing them through as empty strings (which could break URL checks).
   */
  emptyStringAsUndefined: true,
});
