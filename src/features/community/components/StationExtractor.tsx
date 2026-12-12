import { Loader2, Sparkles } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { MAX_EXTRACTION_INPUT_LENGTH, type StationExtraction } from '@/domain/station-extraction'
import { FormError } from '@/features/community/components/FormError'
import {
  extractStationDetails,
  getStationExtractionAvailability,
} from '@/functions/community.functions'

type StationExtractorProps = {
  /** Required form fields that are still empty. */
  missingFields: readonly string[]
  onExtracted: (station: StationExtraction) => void
}

const FAILURE_MESSAGE = 'Could not read the station details right now. Please fill in the form.'

type Outcome = { found: boolean; unreadableUrls: string[] }

function describe({ found }: Outcome, missingFields: readonly string[]): string {
  if (!found) return 'No station details found. Add more information or fill in the form.'
  return missingFields.length > 0
    ? `Form filled. Still needed: ${missingFields.join(', ')}. Check everything before submitting.`
    : 'Form filled. Check everything before submitting.'
}

/** Fills the station form from pasted text. Renders nothing when no model is configured. */
export function StationExtractor({ missingFields, onExtracted }: StationExtractorProps) {
  const contentId = useId()
  const hintId = `${contentId}-hint`
  const [available, setAvailable] = useState(false)
  const [content, setContent] = useState('')
  const [extracting, setExtracting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [outcome, setOutcome] = useState<Outcome | null>(null)

  useEffect(() => {
    let active = true
    getStationExtractionAvailability()
      .then((result) => {
        if (active) setAvailable(result.available)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  if (!available) return null

  const extract = async () => {
    setExtracting(true)
    setErrorMessage(null)
    setOutcome(null)
    try {
      const result = await extractStationDetails({ data: { content } })
      if (!result.ok) {
        setErrorMessage(result.error)
        return
      }
      onExtracted(result.station)
      setOutcome({
        found: Object.keys(result.station).length > 0,
        unreadableUrls: result.unreadableUrls,
      })
    } catch {
      setErrorMessage(FAILURE_MESSAGE)
    } finally {
      setExtracting(false)
    }
  }

  return (
    <div className="space-y-2 border-b border-border pb-4">
      <label
        htmlFor={contentId}
        className="block font-mono text-[11px] uppercase tracking-[0.2em] text-fg-muted"
      >
        Fill with AI (optional)
      </label>
      <textarea
        id={contentId}
        rows={3}
        maxLength={MAX_EXTRACTION_INPUT_LENGTH}
        value={content}
        onChange={(e) => {
          setContent(e.target.value)
          setErrorMessage(null)
        }}
        aria-describedby={hintId}
        placeholder="Paste a stream or website URL, or anything you know about the station..."
        className="w-full resize-none rounded-md border border-border bg-surface px-3 py-2 text-base text-fg placeholder:text-fg-muted/70 focus:border-fg focus:outline-none sm:text-sm"
      />
      <div className="flex items-start justify-between gap-3">
        <p id={hintId} className="font-mono text-[11px] leading-relaxed text-fg-muted">
          This text, and pages it links to, are sent to an AI provider, which may search the web.{' '}
          <span className="whitespace-nowrap">
            {content.length}/{MAX_EXTRACTION_INPUT_LENGTH}
          </span>
        </p>
        <button
          type="button"
          onClick={extract}
          disabled={extracting || !content.trim()}
          className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-sm border border-border px-3.5 font-mono text-xs uppercase tracking-widest text-fg transition-colors hover:border-fg disabled:cursor-not-allowed disabled:opacity-40"
        >
          {extracting ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          {extracting ? 'Reading...' : 'Fill form'}
        </button>
      </div>
      {errorMessage && <FormError message={errorMessage} />}
      <div role="status" className="font-mono text-xs leading-relaxed text-fg">
        {outcome && <p>{describe(outcome, missingFields)}</p>}
        {outcome && outcome.unreadableUrls.length > 0 && (
          <p className="break-all text-fg-muted">
            Could not open: {outcome.unreadableUrls.join(', ')}
          </p>
        )}
      </div>
    </div>
  )
}
