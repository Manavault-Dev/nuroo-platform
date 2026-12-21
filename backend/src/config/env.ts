import { z } from 'zod'

export const envSchema = z.object({
  PORT: z.string().default('3101'),
  NODE_ENV: z.enum(['development', 'staging', 'production', 'test']).default('development'),

  // In production these must be set — validated at startup via assertProductionEnv()
  FIREBASE_PROJECT_ID: z.string().optional(),
  FIREBASE_CLIENT_EMAIL: z.string().optional(),
  FIREBASE_PRIVATE_KEY: z.string().optional(),
  FIREBASE_STORAGE_BUCKET: z.string().optional(),
  GOOGLE_APPLICATION_CREDENTIALS: z.string().optional(),
  // Google Meet / Calendar OAuth (reuses same client as mobile sign-in)
  EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID: z.string().optional(),
  NEXT_PUBLIC_GOOGLE_WEB_CLIENT_ID: z.string().optional(),
  GOOGLE_OAUTH_CLIENT_SECRET: z.string().optional(),
  NEXT_PUBLIC_GOOGLE_OAUTH_CLIENT_SECRET: z.string().optional(),
  GOOGLE_OAUTH_REDIRECT_URI: z.string().optional(),
  NEXT_PUBLIC_GOOGLE_OAUTH_REDIRECT_URI: z.string().optional(),
  // Optional: Service Account fallback (if no user OAuth)
  GOOGLE_CLIENT_EMAIL: z.string().optional(),
  GOOGLE_PRIVATE_KEY: z.string().optional(),
  CORS_ORIGIN: z.string().optional(),

  // Where the platform admin reads downloads and traffic sources from. Every group is optional:
  // a source whose settings are missing shows as "not connected" on the admin page.
  // App Store Connect: a team API key (role "Sales and Reports"), read-only.
  APPSTORE_ISSUER_ID: z.string().optional(),
  APPSTORE_KEY_ID: z.string().optional(),
  APPSTORE_PRIVATE_KEY: z.string().optional(),
  APPSTORE_VENDOR_NUMBER: z.string().optional(),
  // Google Play: the reports bucket (pubsite_prod_rev_…) and the app's package name. Read with
  // the server's own Google identity, invited to Play Console with "View app information".
  PLAY_REPORTS_BUCKET: z.string().optional(),
  PLAY_PACKAGE_NAME: z.string().optional(),
  // Amplitude Dashboard REST API (read-only keys of the project).
  AMPLITUDE_DASHBOARD_API_KEY: z.string().optional(),
  AMPLITUDE_DASHBOARD_SECRET_KEY: z.string().optional(),
  AMPLITUDE_REGION: z.enum(['us', 'eu']).default('us'),
  // Search Console property: "sc-domain:usenuroo.com" or a URL prefix. Read with the server's
  // own Google identity, added there as a user.
  SEARCH_CONSOLE_SITE: z.string().optional(),

  FIREBASE_DEV_PROJECT_ID: z.string().optional(),
  FIREBASE_DEV_CLIENT_EMAIL: z.string().optional(),
  FIREBASE_DEV_PRIVATE_KEY: z.string().optional(),

  FIREBASE_PROD_PROJECT_ID: z.string().optional(),
  FIREBASE_PROD_CLIENT_EMAIL: z.string().optional(),
  FIREBASE_PROD_PRIVATE_KEY: z.string().optional(),

  BOOTSTRAP_SECRET_KEY: z.string().optional(),

  OPENAI_API_KEY: z.string().optional(),

  NEXT_PUBLIC_B2B_URL: z.string().optional(),

  BACKEND_PUBLIC_URL: z.string().optional(),

  FINIK_API_KEY: z.string().optional(),
  FINIK_API_URL: z.string().optional(),
  FINIK_ACCOUNT_ID: z.string().optional(),
  FINIK_PRIVATE_PEM: z.string().optional(),
  FINIK_WEBHOOK_SECRET: z.string().optional(),
  FINIK_WEBHOOK_URL: z.string().optional(),
  FINIK_DEBUG_SIGNATURE: z.string().optional(),

  STRIPE_SECRET_KEY: z.string().optional(),
  STRIPE_PUBLISHABLE_KEY: z.string().optional(),
  STRIPE_WEBHOOK_SECRET: z.string().optional(),
  STRIPE_PRICE_STARTER: z.string().optional(),
  STRIPE_PRICE_GROWTH: z.string().optional(),
  STRIPE_PRICE_ENTERPRISE: z.string().optional(),

  BILLING_MODE: z.enum(['manual', 'stripe_test', 'stripe_live']).default('manual'),
  PLATFORM_ADMIN_SECRET: z.string().optional(),
  CRON_SECRET: z.string().optional(),

  // Email (Resend)
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().optional(),

  // WhatsApp Cloud API (parent phone-OTP auth)
  WHATSAPP_PHONE_NUMBER_ID: z.string().optional(),
  WHATSAPP_ACCESS_TOKEN: z.string().optional(),
  WHATSAPP_TEMPLATE_NAME: z.string().optional(),
  WHATSAPP_TEMPLATE_LANG: z.string().optional(),
  WHATSAPP_BOOKING_TEMPLATE_NAME: z.string().optional(),
  WHATSAPP_BOOKING_TEMPLATE_LANG: z.string().optional(),

  // Google Geocoding API (organization address → map coordinates)
  GOOGLE_MAPS_API_KEY: z.string().optional(),
})

export type Env = z.infer<typeof envSchema>
export type BillingMode = 'manual' | 'stripe_test' | 'stripe_live'
