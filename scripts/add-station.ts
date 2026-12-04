import { existsSync } from 'node:fs'
import path from 'node:path'
import { stdin, stdout } from 'node:process'
import { createInterface } from 'node:readline/promises'
import {
  formatError,
  formatSavedSuccess,
  formatStationPreview,
  formatWarning,
  generateUuidV7,
  getAddStationHelpText,
  insertNewStation,
  isConfirmedAnswer,
  type NewStationDraft,
  normalizeCountryCode,
  normalizeLanguage,
  normalizeOptionalText,
  parseAddStationArgs,
  parseTagsInput,
  shouldUseColor,
  validateHttpUrl,
  validateStationName,
} from './add-station-lib.ts'
import { openWritableSqlite } from './cli-format.ts'

interface Prompter {
  ask: (prompt: string) => Promise<string>
  close: () => void
}

function createPrompter(): Prompter {
  const rl = createInterface({ input: stdin, output: stdout })

  if (stdin.isTTY) {
    return {
      ask: (prompt) => rl.question(prompt),
      close: () => rl.close(),
    }
  }

  const iterator = rl[Symbol.asyncIterator]()
  return {
    ask: async (prompt) => {
      stdout.write(prompt)
      const next = await iterator.next()
      if (next.done) {
        throw new DOMException('Input stream closed', 'AbortError')
      }
      return next.value
    },
    close: () => rl.close(),
  }
}

async function promptValidated<T>(
  prompter: Prompter,
  promptLabel: string,
  presetValue: string | undefined,
  validate: (raw: string) => T,
  useColor: boolean,
): Promise<T> {
  if (presetValue !== undefined) {
    return validate(presetValue)
  }

  for (;;) {
    const answer = await prompter.ask(`${promptLabel}: `)
    try {
      return validate(answer)
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      console.error(formatError(`  ${message}`, { color: useColor }))
    }
  }
}

async function main(): Promise<void> {
  const options = parseAddStationArgs(process.argv.slice(2))
  const useColor = shouldUseColor(Boolean(stdout.isTTY), process.env, options.noColor)

  if (options.help) {
    console.log(getAddStationHelpText({ color: useColor }))
    return
  }

  const resolvedDbPath = path.resolve(options.dbPath)
  if (!existsSync(resolvedDbPath)) {
    throw new Error(`Database file does not exist: ${resolvedDbPath}`)
  }

  const prompter = createPrompter()

  try {
    const name = await promptValidated(
      prompter,
      'Station name (required)',
      options.name,
      validateStationName,
      useColor,
    )
    const streamUrl = await promptValidated(
      prompter,
      'Stream URL (required, http/https)',
      options.streamUrl,
      (raw) => validateHttpUrl(raw, { required: true }),
      useColor,
    )
    const country = await promptValidated(
      prompter,
      'Country (optional, e.g. Brazil)',
      options.country,
      normalizeOptionalText,
      useColor,
    )
    const countryCode = await promptValidated(
      prompter,
      'Country code (optional, 2 letters e.g. BR)',
      options.countryCode,
      normalizeCountryCode,
      useColor,
    )
    const language = await promptValidated(
      prompter,
      'Language (optional, e.g. portuguese)',
      options.language,
      normalizeLanguage,
      useColor,
    )
    const homepageUrl = await promptValidated(
      prompter,
      'Homepage URL (optional, http/https)',
      options.homepageUrl,
      (raw) => validateHttpUrl(raw, { required: false }),
      useColor,
    )
    const logoUrl = await promptValidated(
      prompter,
      'Logo URL (optional, http/https)',
      options.logoUrl,
      (raw) => validateHttpUrl(raw, { required: false }),
      useColor,
    )
    const tags = await promptValidated(
      prompter,
      'Tags (optional, comma-separated e.g. jazz, rock)',
      options.tags,
      parseTagsInput,
      useColor,
    )

    const draft: NewStationDraft = {
      id: generateUuidV7(),
      name,
      country,
      countryCode,
      language,
      streamUrl,
      homepageUrl,
      logoUrl,
      tags,
    }

    console.log(formatStationPreview(draft, resolvedDbPath, { color: useColor }))

    const confirmAnswer = await prompter.ask('Save this station? [y/N]: ')
    if (!isConfirmedAnswer(confirmAnswer)) {
      console.log(formatWarning('Cancelled — no changes were written.', { color: useColor }))
      return
    }

    const sqlite = openWritableSqlite(resolvedDbPath)
    try {
      await insertNewStation(sqlite, draft)
    } finally {
      sqlite.close()
    }

    console.log(formatSavedSuccess(draft, { color: useColor }))
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      console.log(`\n${formatWarning('Cancelled — no changes were written.', { color: useColor })}`)
      return
    }
    throw error
  } finally {
    prompter.close()
  }
}

main().catch((error) => {
  const noColorFlag = process.argv.includes('--no-color')
  const useStderrColor = shouldUseColor(Boolean(process.stderr.isTTY), process.env, noColorFlag)
  const message = error instanceof Error ? error.message : String(error)
  console.error(formatError(`Error: ${message}`, { color: useStderrColor }))
  process.exitCode = 1
})
