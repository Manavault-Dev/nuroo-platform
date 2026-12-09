/**
 * Fastify `trustProxy`: which hop of the request may be believed about the caller's address.
 *
 * On Cloud Run every request comes through exactly one Google front end, which appends the
 * caller's address to X-Forwarded-For; nobody can reach the container directly. Trusting that
 * one hop (the immediate peer) makes `request.ip` the real person, so rate limits count per
 * person, not per proxy. Addresses a caller writes into the header themselves sit further left
 * and are ignored.
 *
 * Not `trustProxy: 1`: since Fastify 5.12 a bare hop count trusts nothing (fails closed).
 */
export function trustCloudRunProxy(_address: string, hop: number): boolean {
  return hop === 0
}
