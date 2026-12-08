/**
 * What counts as a useful action — the definition of an active user in the founder's metrics.
 * Opening the app is not one: doing something that moves a child or a centre forward is.
 *
 * Staff work only through this API, so every successful request on the list below is recorded
 * as it happens. Parents also complete home tasks straight in the app's database; those are
 * read from `tasks` when the report is built (see metricsLoader.ts).
 *
 * Left out on purpose: settings, branding, billing set-up, notifications, push tokens, read and
 * seen marks, reactions, translations, uploads (the post they belong to counts), deletions.
 */
import type { FastifyReply, FastifyRequest } from 'fastify'

import { getFirestore } from '../../infrastructure/database/firebase.js'
import { recordUsefulAction } from './activity.js'

export const USEFUL_KINDS = [
  // staff
  'child', // added or described a child
  'note', // a note, journal entry or diagnostic about a child
  'task', // gave or reviewed a task
  'post', // wrote to parents
  'attendance',
  'money', // an invoice, a payment, an expense
  'invite', // invited or accepted a family
  'booking', // handled a booking
  'content', // built a course, programme or event
  // parents
  'task_done', // did a task with the child
  'message', // answered the centre
  'ai', // asked the assistant about the child
  'signup', // booked, enrolled, left a request or a review
  'connect', // joined a centre
] as const
export type UsefulKind = (typeof USEFUL_KINDS)[number]

type Rule = [methods: string, pattern: RegExp, kind: UsefulKind]

const O = '/orgs/:orgId'
const C = `${O}/children/:childId`
const esc = (path: string) => path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const exact = (path: string) => new RegExp(`^${esc(path)}$`)

const RULES: Rule[] = [
  ['POST', exact(`${O}/children`), 'child'],
  ['POST', exact(`${O}/children/import/commit`), 'child'],
  [
    'PUT PATCH',
    /^\/orgs\/:orgId\/children\/:childId\/(intake|profile|program|enrollment)$/,
    'child',
  ],
  ['POST', /^\/orgs\/:orgId\/children\/:childId\/(feed|notes|journal|diagnostics)$/, 'note'],
  ['PUT', /^\/orgs\/:orgId\/children\/:childId\/(journal|diagnostics)\/:itemId$/, 'note'],
  ['POST', exact(`${C}/feed/:feedItemId/comments`), 'note'],
  ['POST', exact(`${C}/ai-reports/generate`), 'note'],
  ['POST', exact(`${C}/tasks`), 'task'],
  ['PATCH', exact(`${C}/tasks/:taskId/review`), 'task'],
  ['POST', exact(`${O}/assignments`), 'task'],
  ['POST', exact(`${O}/groups/:groupId/assign`), 'task'],
  ['PATCH', exact(`${O}/groups/:groupId/assignments/:assignmentId/submissions/:childId`), 'task'],
  ['POST', exact(`${O}/groups/:groupId/assignments/:assignmentId/comments`), 'task'],
  ['POST', exact(`${O}/posts`), 'post'],
  ['POST', exact(`${O}/posts/video/:uploadId/finish`), 'post'],
  ['POST', exact(`${O}/posts/:postId/threads/:parentUid/messages`), 'post'],
  ['POST', exact(`${O}/attendance`), 'attendance'],
  ['PUT', exact(`${O}/attendance/day`), 'attendance'],
  ['POST', exact(`${O}/cohorts/:cohortId/sessions/:sessionId/attendance`), 'attendance'],
  ['POST', /^\/orgs\/:orgId\/(invoices|payments|expenses|finance)$/, 'money'],
  ['POST', exact(`${O}/invoices/:invoiceId/payments`), 'money'],
  ['POST', /^\/orgs\/:orgId\/children\/:childId\/(charges|payments)$/, 'money'],
  ['PUT', exact(`${C}/fee`), 'money'],
  ['POST', exact(`${O}/recurring-expenses/:recurringId/pay`), 'money'],
  ['POST', exact(`${O}/parent-invites`), 'invite'],
  ['POST', exact(`${C}/invite`), 'invite'],
  ['POST', exact(`${O}/invites`), 'invite'],
  ['POST', exact(`${O}/join-requests/:id/approve`), 'invite'],
  ['POST', exact(`${O}/groups/:groupId/parents`), 'invite'],
  ['POST', exact(`${O}/groups/:groupId/children`), 'invite'],
  ['PUT', exact(`${O}/bookings/:bookingId/status`), 'booking'],
  ['POST', exact(`${O}/bookings/:bookingId/intake/reviewed`), 'booking'],
  [
    'POST',
    /^\/orgs\/:orgId\/(courses|events|cohorts|content\/tasks|content\/roadmaps)$/,
    'content',
  ],
  ['POST', exact(`${O}/courses/:courseId/modules/:moduleId/lessons`), 'content'],

  ['POST', exact('/api/parent/children/:childId/tasks/:taskId/complete'), 'task_done'],
  ['PATCH', exact('/api/parent/children/:childId/tasks/:taskId/submit'), 'task_done'],
  ['POST', exact('/api/parent/content/tasks/:taskId/complete'), 'task_done'],
  ['PATCH', /^\/orgs\/:orgId\/parent\/children\/:childId\/tasks\/:taskId(\/submit)?$/, 'task_done'],
  ['POST', exact(`${O}/parent/content/tasks/:taskId/complete`), 'task_done'],
  [
    'POST',
    /^\/marketplace\/orgs\/:orgId\/courses\/:courseId\/(modules\/:moduleId\/)?lessons\/:lessonId\/complete$/,
    'task_done',
  ],
  ['POST', exact(`${O}/parent/feed/:postId/replies`), 'message'],
  ['POST', exact('/api/conversations/:convId/messages'), 'message'],
  ['POST', exact('/api/parent/ai/ask'), 'ai'],
  ['POST', exact('/marketplace/organizations/:orgId/bookings'), 'signup'],
  ['POST', /^\/marketplace\/orgs\/:orgId\/(courses\/:courseId\/enroll|leads|reviews)$/, 'signup'],
  ['POST', exact('/marketplace/cohorts/:orgId/:cohortId/enroll'), 'signup'],
  ['POST', exact('/marketplace/events/:eventId/register'), 'signup'],
  ['POST', /^\/(invites\/child\/:token\/accept|join-links\/:code\/join|join)$/, 'connect'],
  ['POST', /^(\/api)?\/org\/parent-invites\/(accept|use)$/, 'connect'],
]

/** The useful action a route stands for, or null. `route` is the pattern, e.g. `/v1/orgs/:orgId/posts`. */
export function usefulKindOf(method: string, route: string | undefined): UsefulKind | null {
  if (!route) return null
  const path = route.startsWith('/v1/') ? route.slice(3) : route
  for (const [methods, pattern, kind] of RULES) {
    if (methods.split(' ').includes(method) && pattern.test(path)) return kind
  }
  return null
}

/** onResponse hook: a signed-in person's successful useful request is recorded for the day. */
export async function recordUsefulRequest(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  const uid = request.user?.uid
  if (!uid || reply.statusCode < 200 || reply.statusCode >= 300) return
  const kind = usefulKindOf(request.method, request.routeOptions?.url)
  if (kind) recordUsefulAction(getFirestore(), uid, kind)
}
