import { Flag } from 'lucide-react'
import { type FormEvent, useId, useState } from 'react'
import { ModalDialog } from '@/components/ui/ModalDialog'
import {
  MAX_REPORT_DETAILS_LENGTH,
  STATION_REPORT_REASON_META,
  STATION_REPORT_REASONS,
  type StationReportReason,
} from '@/domain/report'
import { getSafeHttpHost, type Station } from '@/domain/station'
import { FormError } from '@/features/community/components/FormError'
import { GitHubIssueResultView } from '@/features/community/components/GitHubIssueResultView'
import { SubmissionActions } from '@/features/community/components/SubmissionActions'
import { useSubmission } from '@/features/community/useSubmission'
import { submitStationReport } from '@/functions/community.functions'

type ReportStationDialogProps = {
  station: Station
  defaultReason?: StationReportReason
  onClose: () => void
}

export function ReportStationDialog({ station, defaultReason, onClose }: ReportStationDialogProps) {
  const detailsId = useId()
  const [reason, setReason] = useState<StationReportReason | null>(defaultReason ?? null)
  const [details, setDetails] = useState('')
  const { submitting, errorMessage, result, submit, clearError } = useSubmission(
    'Could not submit your report right now. Please try again.',
  )

  const streamHost = getSafeHttpHost(station.streamUrl)
  const stationMeta = [station.country, streamHost].filter(Boolean).join(' · ')

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!reason || submitting) return

    await submit(() =>
      submitStationReport({
        data: {
          stationId: station.id,
          reason,
          ...(details.trim() ? { details: details.trim() } : {}),
        },
      }),
    )
  }

  return (
    <ModalDialog
      eyebrow={
        <>
          <Flag className="h-3 w-3" aria-hidden="true" />
          Community report
        </>
      }
      title={`Report ${station.name}`}
      subtitle={stationMeta || undefined}
      closeAriaLabel="Close report dialog"
      onClose={onClose}
    >
      {result ? (
        <GitHubIssueResultView
          result={result}
          submittedTitle="Report submitted"
          submittedMessage="Thanks for helping keep Antenna accurate. Your report has been logged on GitHub."
          prefillMessage="Open the pre-filled GitHub issue below to submit your report for this station."
          onClose={onClose}
        />
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <fieldset className="space-y-2">
            <legend className="mb-2 font-mono text-[11px] uppercase tracking-[0.2em] text-fg-muted">
              What&apos;s wrong with this station?
            </legend>

            <div className="space-y-2">
              {STATION_REPORT_REASONS.map((option) => {
                const meta = STATION_REPORT_REASON_META[option]
                const selected = reason === option
                return (
                  <label
                    key={option}
                    className={`flex cursor-pointer items-start gap-3 rounded-md border p-3 transition-colors ${
                      selected
                        ? 'border-fg bg-surface-2'
                        : 'border-border bg-surface hover:border-fg/50 hover:bg-surface-2/60'
                    }`}
                  >
                    <input
                      type="radio"
                      name="report-reason"
                      value={option}
                      checked={selected}
                      onChange={() => {
                        setReason(option)
                        clearError()
                      }}
                      className="mt-1 h-4 w-4 shrink-0 cursor-pointer accent-fg"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block font-mono text-xs font-semibold text-fg">
                        {meta.label}
                      </span>
                      <span className="mt-0.5 block text-xs leading-snug text-fg-muted">
                        {meta.description}
                      </span>
                    </span>
                  </label>
                )
              })}
            </div>
          </fieldset>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label
                htmlFor={detailsId}
                className="font-mono text-[11px] uppercase tracking-[0.2em] text-fg-muted"
              >
                Additional details (optional)
              </label>
              <span className="font-mono text-[10px] text-fg-muted">
                {details.length}/{MAX_REPORT_DETAILS_LENGTH}
              </span>
            </div>
            <textarea
              id={detailsId}
              name="details"
              rows={3}
              maxLength={MAX_REPORT_DETAILS_LENGTH}
              value={details}
              onChange={(e) => {
                setDetails(e.target.value)
                clearError()
              }}
              placeholder="Optional: add any extra details to help verify or fix this station..."
              className="w-full resize-none rounded-md border border-border bg-surface px-3 py-2 text-base text-fg placeholder:text-fg-muted/70 focus:border-fg focus:outline-none sm:text-sm"
            />
          </div>

          {errorMessage && <FormError message={errorMessage} />}

          <SubmissionActions
            label="Submit report"
            submittingLabel="Submitting..."
            submitting={submitting}
            disabled={!reason}
            onCancel={onClose}
          />
        </form>
      )}
    </ModalDialog>
  )
}
