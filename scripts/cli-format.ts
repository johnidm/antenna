import { DatabaseSync } from 'node:sqlite'
import { styleText } from 'node:util'

export type StyleFormat = Parameters<typeof styleText>[0]

export interface FormatOptions {
  color?: boolean
}

export function createStyler(enabled: boolean) {
  return (format: StyleFormat, text: string): string =>
    enabled ? styleText(format, text, { validateStream: false }) : text
}

export function shouldUseColor(
  isTTY: boolean,
  env: Record<string, string | undefined> = process.env,
  noColorFlag = false,
): boolean {
  if (noColorFlag) return false
  if (env.NO_COLOR !== undefined && env.NO_COLOR !== '') return false
  if (env.FORCE_COLOR !== undefined) {
    return env.FORCE_COLOR !== '0' && env.FORCE_COLOR.toLowerCase() !== 'false'
  }
  return isTTY
}

export function formatWarning(message: string, options: FormatOptions = {}): string {
  const s = createStyler(Boolean(options.color))
  return s(['bold', 'yellow'], message)
}

export function formatError(message: string, options: FormatOptions = {}): string {
  const s = createStyler(Boolean(options.color))
  return s(['bold', 'red'], message)
}

/** pnpm 10 forwards a leading `--` separator verbatim to script argv. */
export function stripPnpmArgSeparator(argv: string[]): string[] {
  return argv[0] === '--' ? argv.slice(1) : argv
}

export function openWritableSqlite(dbPath: string): DatabaseSync {
  const sqlite = new DatabaseSync(dbPath)
  sqlite.exec('PRAGMA journal_mode = DELETE; PRAGMA busy_timeout = 5000;')
  return sqlite
}
