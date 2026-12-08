/**
 * Small pieces the expense routes share: reading a request body, and the error shapes.
 */
import type { FastifyReply } from 'fastify'
import type { ZodType } from 'zod'

export const errorSchema = {
  type: 'object',
  required: ['error'],
  additionalProperties: true,
  properties: { error: { type: 'string' }, code: { type: 'string' } },
} as const

export const orgParamsSchema = {
  type: 'object',
  required: ['orgId'],
  properties: { orgId: { type: 'string' } },
} as const

export const WRITE_RATE_LIMIT = { rateLimit: { max: 60, timeWindow: '1 minute' } } as const

/** The validated body, or null after answering 400 with what was wrong. */
export function readBody<T>(schema: ZodType<T>, body: unknown, reply: FastifyReply): T | null {
  const parsed = schema.safeParse(body ?? {})
  if (parsed.success) return parsed.data
  reply.code(400).send({
    error: parsed.error.issues[0]?.message ?? 'Invalid request',
    code: 'VALIDATION_ERROR',
    details: parsed.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message })),
  })
  return null
}
