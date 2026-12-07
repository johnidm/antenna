import { Loader2, Radio } from 'lucide-react'
import { type FormEvent, useId, useMemo, useState } from 'react'
import { ModalDialog } from '@/components/ui/ModalDialog'
import { SearchableSelect, type SearchableSelectOption } from '@/components/ui/SearchableSelect'
import { POPULAR_GENRES } from '@/domain/genres'
import type { GitHubIssueSubmissionResult } from '@/domain/github-issues'
import { toSafeHttpUrl } from '@/domain/station'
import { MAX_STATION_NAME_LENGTH, MAX_STATION_URL_LENGTH } from '@/domain/station-submission'
import { FormError } from '@/features/community/components/FormError'
import { GitHubIssueResultView } from '@/features/community/components/GitHubIssueResultView'
import { submitNewStation } from '@/functions/community.functions'
import { useCountries } from '@/hooks/useCountries'

type SubmitStationDialogProps = {
  onClose: () => void
}

const inputClassName =
  'w-full rounded-md border border-border bg-surface px-3 py-2 text-base text-fg placeholder:text-fg-muted/70 focus:border-fg focus:outline-none sm:text-sm'

const labelClassName = 'mb-1.5 block font-mono text-[11px] uppercase tracking-[0.2em] text-fg-muted'

export function SubmitStationDialog({ onClose }: SubmitStationDialogProps) {
  const formId = useId()
  const countries = useCountries()
  const countryOptions = useMemo<SearchableSelectOption[]>(
    () =>
      countries.map((item) => ({
        value: item.name,
        label: item.name,
        ...(item.code ? { keywords: item.code } : {}),
      })),
    [countries],
  )

  const genreOptions = useMemo<SearchableSelectOption[]>(
    () =>
      POPULAR_GENRES.map((item) => ({
        value: item.label,
        label: item.label,
        keywords: item.tag,
      })),
    [],
  )

  const [name, setName] = useState('')
  const [streamUrl, setStreamUrl] = useState('')
  const [country, setCountry] = useState('')
  const [genres, setGenres] = useState<string[]>([])
  const [homepageUrl, setHomepageUrl] = useState('')
  const [logoUrl, setLogoUrl] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [result, setResult] = useState<Extract<GitHubIssueSubmissionResult, { ok: true }> | null>(
    null,
  )

  const canSubmit = Boolean(name.trim() && streamUrl.trim() && country.trim() && genres.length > 0)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!canSubmit || submitting) return

    const safeStreamUrl = toSafeHttpUrl(streamUrl)
    if (!safeStreamUrl) {
      setErrorMessage('Streaming URL must be a valid http:// or https:// URL.')
      return
    }

    const trimmedHomepage = homepageUrl.trim()
    if (trimmedHomepage && !toSafeHttpUrl(trimmedHomepage)) {
      setErrorMessage('Website must be a valid http:// or https:// URL.')
      return
    }

    const trimmedLogo = logoUrl.trim()
    if (trimmedLogo && !toSafeHttpUrl(trimmedLogo)) {
      setErrorMessage('Logo must be a valid http:// or https:// URL.')
      return
    }

    setSubmitting(true)
    setErrorMessage(null)

    try {
      const response = await submitNewStation({
        data: {
          name: name.trim(),
          streamUrl: safeStreamUrl,
          country: country.trim(),
          genre: genres.join(', '),
          ...(trimmedHomepage ? { homepageUrl: trimmedHomepage } : {}),
          ...(trimmedLogo ? { logoUrl: trimmedLogo } : {}),
        },
      })

      if (!response.ok) {
        setErrorMessage(response.error)
        return
      }

      setResult(response)
    } catch {
      setErrorMessage('Could not submit the station right now. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const nameId = `${formId}-name`
  const streamUrlId = `${formId}-stream-url`
  const countryId = `${formId}-country`
  const genreId = `${formId}-genre`
  const websiteId = `${formId}-website`
  const logoId = `${formId}-logo`

  return (
    <ModalDialog
      eyebrow={
        <>
          <Radio className="h-3 w-3" aria-hidden="true" />
          Community submission
        </>
      }
      title="Submit a Station"
      subtitle="Suggest a live radio station to add to Antenna."
      closeAriaLabel="Close station submission dialog"
      onClose={onClose}
    >
      {result ? (
        <GitHubIssueResultView
          result={result}
          submittedTitle="Station submitted"
          submittedMessage="Thanks for contributing to Antenna. Your station submission has been opened on GitHub for review."
          prefillMessage="Open the pre-filled GitHub issue below to submit this station to the community."
          onClose={onClose}
        />
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor={nameId} className={labelClassName}>
              Station name
            </label>
            <input
              id={nameId}
              name="name"
              type="text"
              required
              maxLength={MAX_STATION_NAME_LENGTH}
              value={name}
              onChange={(e) => {
                setName(e.target.value)
                setErrorMessage(null)
              }}
              placeholder="e.g. Rádio Aurora"
              className={inputClassName}
            />
          </div>

          <div>
            <label htmlFor={streamUrlId} className={labelClassName}>
              Streaming URL
            </label>
            <input
              id={streamUrlId}
              name="streamUrl"
              type="url"
              required
              maxLength={MAX_STATION_URL_LENGTH}
              value={streamUrl}
              onChange={(e) => {
                setStreamUrl(e.target.value)
                setErrorMessage(null)
              }}
              placeholder="https://stream.example.com/live"
              className={inputClassName}
            />
          </div>

          <div>
            <label htmlFor={countryId} className={labelClassName}>
              Country
            </label>
            <SearchableSelect
              id={countryId}
              name="country"
              value={country}
              options={countryOptions}
              onChange={(nextCountry) => {
                setCountry(nextCountry)
                setErrorMessage(null)
              }}
              placeholder="Select a country"
              searchPlaceholder="Search countries..."
              emptyMessage="No countries found"
              visibleItems={5}
              allowCustomValue
              required
            />
          </div>

          <div>
            <label htmlFor={genreId} className={labelClassName}>
              Genre
            </label>
            <SearchableSelect
              multiple
              id={genreId}
              name="genre"
              value={genres}
              options={genreOptions}
              onChange={(nextGenres) => {
                setGenres(nextGenres)
                setErrorMessage(null)
              }}
              placeholder="Select genres"
              searchPlaceholder="Search or add genres..."
              emptyMessage="No genres found"
              visibleItems={5}
              allowCustomValue
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor={websiteId} className={labelClassName}>
                Website (optional)
              </label>
              <input
                id={websiteId}
                name="homepageUrl"
                type="url"
                maxLength={MAX_STATION_URL_LENGTH}
                value={homepageUrl}
                onChange={(e) => {
                  setHomepageUrl(e.target.value)
                  setErrorMessage(null)
                }}
                placeholder="https://example.com"
                className={inputClassName}
              />
            </div>

            <div>
              <label htmlFor={logoId} className={labelClassName}>
                Logo (optional)
              </label>
              <input
                id={logoId}
                name="logoUrl"
                type="url"
                maxLength={MAX_STATION_URL_LENGTH}
                value={logoUrl}
                onChange={(e) => {
                  setLogoUrl(e.target.value)
                  setErrorMessage(null)
                }}
                placeholder="https://example.com/logo.png"
                className={inputClassName}
              />
            </div>
          </div>

          {errorMessage && <FormError message={errorMessage} />}

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3.5">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-10 cursor-pointer items-center rounded-sm border border-border px-3.5 font-mono text-xs uppercase tracking-widest text-fg-muted transition-colors hover:border-fg hover:text-fg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!canSubmit || submitting}
              className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-sm bg-fg px-4 font-mono text-xs uppercase tracking-widest text-bg transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  Submitting...
                </>
              ) : (
                'Submit station'
              )}
            </button>
          </div>
        </form>
      )}
    </ModalDialog>
  )
}
