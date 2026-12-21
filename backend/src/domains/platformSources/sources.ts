/**
 * Puts the four outside sources side by side for a period. Each one is asked on its own: one
 * that is not set up says what is missing, one that fails says why, and the others still answer.
 */
import { dayOf } from '../platformMetrics/days.js'
import { fetchWebTraffic, type AmplitudeConfig } from './amplitude.js'
import { fetchAppStoreDownloads, type AppStoreConfig } from './appStore.js'
import { googleAccessToken } from './googleAuth.js'
import { PLAY_SCOPE, fetchGooglePlayInstalls, type GooglePlayConfig } from './googlePlay.js'
import { SEARCH_CONSOLE_SCOPE, fetchSearchTraffic } from './searchConsole.js'
import { SourceError, type Fetch, type SourceResult, type SourcesReport } from './sources.types.js'

/** The settings of the server, as the config module reads them. */
export interface SourcesEnv {
  APPSTORE_ISSUER_ID?: string
  APPSTORE_KEY_ID?: string
  APPSTORE_PRIVATE_KEY?: string
  APPSTORE_VENDOR_NUMBER?: string
  PLAY_REPORTS_BUCKET?: string
  PLAY_PACKAGE_NAME?: string
  AMPLITUDE_DASHBOARD_API_KEY?: string
  AMPLITUDE_DASHBOARD_SECRET_KEY?: string
  AMPLITUDE_REGION?: 'us' | 'eu'
  SEARCH_CONSOLE_SITE?: string
}

export interface SourcesDeps {
  env: SourcesEnv
  fetcher?: Fetch
  /** an access token for a Google scope; the server's own identity by default */
  googleToken?: (scope: string) => Promise<string>
  now?: Date
}

const missingOf = (env: SourcesEnv, names: (keyof SourcesEnv)[]) => names.filter((n) => !env[n])

async function run<T>(
  source: string,
  missing: string[],
  job: () => Promise<T>
): Promise<SourceResult<T>> {
  if (missing.length > 0) return { status: 'not_configured', missing }
  try {
    return { status: 'ok', data: await job() }
  } catch (error: unknown) {
    if (error instanceof SourceError) return { status: 'error', message: error.message }
    // The details can name hosts and parameters: they go to the log, not to the page.
    console.error(
      JSON.stringify({
        event: 'platform_source_failed',
        source,
        error: error instanceof Error ? error.message : String(error),
      })
    )
    return {
      status: 'error',
      message:
        'Источник не ответил или ответил не так, как ожидалось. Подробности в журнале сервера.',
    }
  }
}

async function googleToken(deps: SourcesDeps, scope: string): Promise<string> {
  try {
    return await (deps.googleToken ?? googleAccessToken)(scope)
  } catch {
    throw new SourceError(
      'Сервер не смог получить доступ от Google. На Cloud Run он работает под своим сервисным аккаунтом; локально такого доступа нет.'
    )
  }
}

export async function loadSources(
  range: { from: string; to: string },
  deps: SourcesDeps
): Promise<SourcesReport> {
  const { env } = deps
  const now = deps.now ?? new Date()
  const today = dayOf(now)

  const [appStore, googlePlay, web, searchConsole] = await Promise.all([
    run(
      'app_store',
      missingOf(env, [
        'APPSTORE_ISSUER_ID',
        'APPSTORE_KEY_ID',
        'APPSTORE_PRIVATE_KEY',
        'APPSTORE_VENDOR_NUMBER',
      ]),
      () => {
        const config: AppStoreConfig = {
          issuerId: env.APPSTORE_ISSUER_ID!,
          keyId: env.APPSTORE_KEY_ID!,
          privateKey: env.APPSTORE_PRIVATE_KEY!,
          vendorNumber: env.APPSTORE_VENDOR_NUMBER!,
        }
        return fetchAppStoreDownloads(config, range, today, deps.fetcher, now)
      }
    ),
    run('google_play', missingOf(env, ['PLAY_REPORTS_BUCKET', 'PLAY_PACKAGE_NAME']), async () => {
      const config: GooglePlayConfig = {
        bucket: env.PLAY_REPORTS_BUCKET!,
        packageName: env.PLAY_PACKAGE_NAME!,
      }
      return fetchGooglePlayInstalls(
        config,
        range,
        today,
        await googleToken(deps, PLAY_SCOPE),
        deps.fetcher
      )
    }),
    run(
      'amplitude',
      missingOf(env, ['AMPLITUDE_DASHBOARD_API_KEY', 'AMPLITUDE_DASHBOARD_SECRET_KEY']),
      () => {
        const config: AmplitudeConfig = {
          apiKey: env.AMPLITUDE_DASHBOARD_API_KEY!,
          secretKey: env.AMPLITUDE_DASHBOARD_SECRET_KEY!,
          region: env.AMPLITUDE_REGION ?? 'us',
        }
        return fetchWebTraffic(config, range, deps.fetcher)
      }
    ),
    run('search_console', missingOf(env, ['SEARCH_CONSOLE_SITE']), async () =>
      fetchSearchTraffic(
        env.SEARCH_CONSOLE_SITE!,
        range,
        today,
        await googleToken(deps, SEARCH_CONSOLE_SCOPE),
        deps.fetcher
      )
    ),
  ])

  return {
    generatedAt: now.toISOString(),
    range,
    appStore,
    googlePlay,
    web,
    searchConsole,
  }
}
