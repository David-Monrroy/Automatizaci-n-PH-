import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { betterAuth } from "better-auth";

import { authDb } from "@/db";
import { authSchema } from "@/db/schema";
import { env } from "@/lib/env";

export const auth = betterAuth({
  appName: "Gestión PH",
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  database: drizzleAdapter(authDb, {
    provider: "pg",
    schema: authSchema,
  }),
  emailAndPassword: {
    enabled: true,
    disableSignUp: env.NODE_ENV === "production" || env.ALLOW_DEV_SIGNUP !== "true",
    minPasswordLength: 12,
    maxPasswordLength: 128,
    revokeSessionsOnPasswordReset: true,
  },
  session: {
    expiresIn: 60 * 60 * 8,
    updateAge: 60 * 60,
  },
  advanced: {
    database: {
      generateId: "uuid",
    },
    cookiePrefix: "gestion_ph",
    useSecureCookies: env.NODE_ENV === "production",
  },
  rateLimit: {
    enabled: true,
    window: 60,
    max: 60,
  },
  trustedOrigins: [env.NEXT_PUBLIC_APP_URL],
});
