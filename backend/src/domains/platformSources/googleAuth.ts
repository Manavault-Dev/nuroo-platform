import { GoogleAuth } from 'google-auth-library'

const clients = new Map<string, GoogleAuth>()

/**
 * A short-lived access token for the server's own Google identity (on Cloud Run, the service
 * account it runs as): no key file to keep. The identity must be added where the data lives
 * (Play Console, Search Console).
 */
export async function googleAccessToken(scope: string): Promise<string> {
  let auth = clients.get(scope)
  if (!auth) {
    auth = new GoogleAuth({ scopes: [scope] })
    clients.set(scope, auth)
  }
  const token = await auth.getAccessToken()
  if (!token) throw new Error('Google gave no access token to this server')
  return token
}

/** Who the server is for Google, so the admin can be told which account to invite. */
export async function googleIdentity(): Promise<string | null> {
  try {
    const auth = new GoogleAuth({ scopes: ['https://www.googleapis.com/auth/cloud-platform'] })
    const credentials = await auth.getCredentials()
    return credentials.client_email ?? null
  } catch {
    return null
  }
}
