import { createServerFn } from '@tanstack/react-start'
import { type StationReportInput, validateStationReportInput } from '@/domain/report'
import { validateStationExtractionInput } from '@/domain/station-extraction'
import {
  type StationSubmissionInput,
  validateStationSubmissionInput,
} from '@/domain/station-submission'
import { type SuggestionInput, validateSuggestionInput } from '@/domain/suggestion'
import { resolveExtractionModel } from '@/server/ai-model.server'
import {
  submitNewStationForUi,
  submitStationReportForUi,
  submitSuggestionForUi,
} from '@/server/services/community.server'
import { extractStationForUi } from '@/server/services/station-extraction.server'

export const submitStationReport = createServerFn({ method: 'POST' })
  .validator((input: StationReportInput) => validateStationReportInput(input))
  .handler(async ({ data }) => {
    return submitStationReportForUi(data)
  })

export const submitNewStation = createServerFn({ method: 'POST' })
  .validator((input: StationSubmissionInput) => validateStationSubmissionInput(input))
  .handler(async ({ data }) => {
    return submitNewStationForUi(data)
  })

export const submitSuggestion = createServerFn({ method: 'POST' })
  .validator((input: SuggestionInput) => validateSuggestionInput(input))
  .handler(async ({ data }) => {
    return submitSuggestionForUi(data)
  })

export const getStationExtractionAvailability = createServerFn({ method: 'GET' }).handler(
  async () => ({ available: resolveExtractionModel() !== null }),
)

export const extractStationDetails = createServerFn({ method: 'POST' })
  .validator((input: { content: string }) => validateStationExtractionInput(input))
  .handler(async ({ data }) => {
    return extractStationForUi(data)
  })
