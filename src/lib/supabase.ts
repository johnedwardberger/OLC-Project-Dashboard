import { createClient } from '@supabase/supabase-js'
import { env, isConfigured } from './env'

/**
 * The single Supabase client for the app. It only ever uses the public
 * (anon / publishable) key; Row Level Security protects the data.
 * The service-role key must never be referenced from frontend code.
 */
export const supabase = createClient(
  isConfigured ? env.supabaseUrl : 'http://localhost:54321',
  isConfigured ? env.supabaseAnonKey : 'not-configured',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      // Auth links (magic link, reset, invite) are handled in lib/auth-redirect.ts
      // because the app uses a HashRouter and the tokens also arrive in the hash.
      detectSessionInUrl: false,
      flowType: 'implicit',
    },
  },
)

/** Base URL of the app, used as the target of emailed auth links. */
export function appBaseUrl(): string {
  return `${window.location.origin}${import.meta.env.BASE_URL}`
}
