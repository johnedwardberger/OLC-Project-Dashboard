import { supabase } from './supabase'

export type AuthLinkType = 'recovery' | 'invite' | 'magiclink' | 'signup' | 'email_change' | 'unknown'

export interface AuthLinkResult {
  /** Route to show once the link has been handled. */
  route: string
  /** Error message to show on the sign-in screen, if the link failed. */
  error?: string
}

/** Parses the token fragment Supabase appends to emailed links (#access_token=...&type=...). */
export function parseAuthFragment(hash: string): URLSearchParams | null {
  const raw = hash.startsWith('#') ? hash.slice(1) : hash
  if (!raw.includes('access_token=') && !raw.includes('error=') && !raw.includes('error_description=')) {
    return null
  }
  return new URLSearchParams(raw)
}

export function routeForLinkType(type: string | null): string {
  switch (type) {
    case 'recovery':
      return '/reset-password'
    case 'invite':
      return '/set-password'
    default:
      return '/'
  }
}

/**
 * Runs once before the router mounts. If the URL carries tokens from an
 * emailed link, store the session and return the route to open next.
 */
export async function handleAuthRedirect(): Promise<AuthLinkResult | null> {
  const params = parseAuthFragment(window.location.hash)
  if (!params) return null

  const clean = (route: string) => {
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#${route}`)
  }

  const errorDescription = params.get('error_description') ?? params.get('error')
  if (errorDescription) {
    clean('/sign-in')
    return {
      route: '/sign-in',
      error: `That link didn't work: ${errorDescription.replace(/\+/g, ' ')}. Links expire after a while, so please request a new one.`,
    }
  }

  const accessToken = params.get('access_token')
  const refreshToken = params.get('refresh_token')
  if (!accessToken || !refreshToken) {
    clean('/sign-in')
    return { route: '/sign-in', error: 'That link is incomplete. Please request a new one.' }
  }

  const { error } = await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken })
  if (error) {
    clean('/sign-in')
    return { route: '/sign-in', error: `That link didn't work: ${error.message}` }
  }

  const route = routeForLinkType(params.get('type'))
  clean(route)
  return { route }
}
