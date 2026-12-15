export interface EnvironmentLabel {
  text: 'DEV' | 'TEST'
  tone: 'dev' | 'test'
}

/**
 * The header badge for the API's environment: DEV and TEST are labeled, each
 * in its own color; production shows nothing, and so does the time before the
 * answer arrives (or a value this version does not know).
 */
export function environmentLabel(
  environment: string | undefined,
): EnvironmentLabel | undefined {
  if (environment === 'dev') return { text: 'DEV', tone: 'dev' }
  if (environment === 'test') return { text: 'TEST', tone: 'test' }
  return undefined
}

/** The status line's server part: DEV, TEST or Production, and "HTTPS, self-signed" when the API says so. */
export function serverText(
  health: { environment: string; tls?: string } | undefined,
): string | undefined {
  if (!health) return undefined
  const env = environmentLabel(health.environment)?.text ?? 'Production'
  return health.tls === 'self-signed' ? `${env} · HTTPS, self-signed` : env
}
