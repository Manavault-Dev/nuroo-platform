# Glossary

Words we use in code, API and conversations.

| Term                       | Meaning                                                                                                                                              |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Organization (org, centre) | A child-development centre that is a customer. The unit of data ownership and billing.                                                               |
| Branch                     | A location of an organization. Team members have a position per branch; the position decides their rights.                                           |
| Org admin                  | Manages an organization: team, children, money, plan. Also the account role `org_admin`.                                                             |
| Specialist                 | A teacher, therapist or other staff member who works with children. Role `specialist`. Sees all children of their centre or branch.                  |
| Parent                     | A child's guardian, using the mobile app. Role `parent`. One parent account can have several children.                                               |
| Child                      | A person receiving services. Lives under an organization (`organizations/{org}/children`), linked to a parent through `parentUserId` and `assigned`. |
| `assigned`                 | A child document flag: true when the parent's connection is active; revoked connections give no access.                                              |
| Join link / invite code    | How staff and parents connect to an organization. Staff codes and per-child parent links exist.                                                      |
| Group                      | A set of children (or parents) used to send content or posts to many at once.                                                                        |
| Post / news                | Content a centre publishes for parents: text, photos, videos. Has an audience.                                                                       |
| Audience                   | Who a post is for: the whole `organization`, a `group`, or one `child`.                                                                              |
| Plan                       | `nuroo` (basic) or `nuroo_business` (advanced features such as finance). `isBusiness` is true only for `nuroo_business`.                             |
| Early access               | Current mode where the platform is free for everyone; billing is hidden while it is on.                                                              |
| Remote config (app)        | A document the mobile app reads for maintenance mode, minimum version and feature flags.                                                             |
| Shrink job                 | Cloud Run Job that re-encodes heavy videos to 720p; see [video runbook](runbooks/video.md).                                                          |
| Probe                      | An automated check that behaves like a user. `video-probe` plays a large video as a parent hourly.                                                   |
| Test organization          | The founder's own centre `Цкцуку`, the only place where tests may write to production.                                                               |
| Mobile app                 | `nuroo-app`, the Expo app used by parents and specialists.                                                                                           |

If a term is missing or wrong, fix it in the same pull request that exposed the gap.
