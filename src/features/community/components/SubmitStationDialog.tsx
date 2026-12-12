import { Radio } from 'lucide-react'
import { type FormEvent, useId, useMemo, useState } from 'react'
import { ModalDialog } from '@/components/ui/ModalDialog'
import { SearchableSelect, type SearchableSelectOption } from '@/components/ui/SearchableSelect'
import { POPULAR_GENRES } from '@/domain/genres'
import { toSafeHttpUrl } from '@/domain/station'
import type { StationExtraction } from '@/domain/station-extraction'
import { MAX_STATION_NAME_LENGTH, MAX_STATION_URL_LENGTH } from '@/domain/station-submission'
import { FormError } from '@/features/community/components/FormError'
import { GitHubIssueResultView } from '@/features/community/components/GitHubIssueResultView'
import { StationExtractor } from '@/features/community/components/StationExtractor'
import { SubmissionActions } from '@/features/community/components/SubmissionActions'
import { useSubmission } from '@/features/community/useSubmission'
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
        value: item.tag,
        label: item.tag,
        keywords: item.label,
      })),
    [],
  )

  const [name, setName] = useState('')
  const [streamUrl, setStreamUrl] = useState('')
  const [country, setCountry] = useState('')
  const [genres, setGenres] = useState<string[]>([])
  const [homepageUrl, setHomepageUrl] = useState('')
  const [logoUrl, setLogoUrl] = useState('')
  const { submitting, errorMessage, result, submit, clearError, showError } = useSubmission(
    'Could not submit the station right now. Please try again.',
  )

  const canSubmit = Boolean(name.trim() && country.trim() && genres.length > 0)

  const missingFields = [
    !name.trim() && 'station name',
    !country.trim() && 'country',
    genres.length === 0 && 'genre',
  ].filter((field) => typeof field === 'string')

  // Only what was found replaces a value; everything else is left as typed.
  const applyExtraction = (station: StationExtraction) => {
    if (station.name) setName(station.name)
    if (station.streamUrl) setStreamUrl(station.streamUrl)
    if (station.country) setCountry(station.country)
    if (station.genres) setGenres(station.genres)
    if (station.homepageUrl) setHomepageUrl(station.homepageUrl)
    if (station.logoUrl) setLogoUrl(station.logoUrl)
    clearError()
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!canSubmit || submitting) return

    const trimmedStreamUrl = streamUrl.trim()
    const safeStreamUrl = toSafeHttpUrl(trimmedStreamUrl)
    if (trimmedStreamUrl && !safeStreamUrl) {
      showError('Streaming URL must be a valid http:// or https:// URL.')
      return
    }

    const trimmedHomepage = homepageUrl.trim()
    if (trimmedHomepage && !toSafeHttpUrl(trimmedHomepage)) {
      showError('Website must be a valid http:// or https:// URL.')
      return
    }

    const trimmedLogo = logoUrl.trim()
    if (trimmedLogo && !toSafeHttpUrl(trimmedLogo)) {
      showError('Logo must be a valid http:// or https:// URL.')
      return
    }

    await submit(() =>
      submitNewStation({
        data: {
          name: name.trim(),
          ...(safeStreamUrl ? { streamUrl: safeStreamUrl } : {}),
          country: country.trim(),
          genre: genres.join(', '),
          ...(trimmedHomepage ? { homepageUrl: trimmedHomepage } : {}),
          ...(trimmedLogo ? { logoUrl: trimmedLogo } : {}),
        },
      }),
    )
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
          <StationExtractor missingFields={missingFields} onExtracted={applyExtraction} />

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
                clearError()
              }}
              placeholder="e.g. Rádio Aurora"
              className={inputClassName}
            />
          </div>

          <div>
            <label htmlFor={streamUrlId} className={labelClassName}>
              Streaming URL (optional)
            </label>
            <input
              id={streamUrlId}
              name="streamUrl"
              type="url"
              maxLength={MAX_STATION_URL_LENGTH}
              value={streamUrl}
              onChange={(e) => {
                setStreamUrl(e.target.value)
                clearError()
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
                clearError()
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
                // Genres are lowercase, including ones typed by hand.
                setGenres([...new Set(nextGenres.map((genre) => genre.toLowerCase()))])
                clearError()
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
                  clearError()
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
                  clearError()
                }}
                placeholder="https://example.com/logo.png"
                className={inputClassName}
              />
            </div>
          </div>

          {errorMessage && <FormError message={errorMessage} />}

          <SubmissionActions
            label="Submit station"
            submittingLabel="Submitting..."
            submitting={submitting}
            disabled={!canSubmit}
            onCancel={onClose}
          />
        </form>
      )}
    </ModalDialog>
  )
}
