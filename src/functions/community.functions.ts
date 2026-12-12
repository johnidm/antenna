import { createServerFn } from '@tanstack/react-start'
import { type StationReportInput, validateStationReportInput } from '@/domain/report'
import {
  type StationSubmissionInput,
  validateStationSubmissionInput,
} from '@/domain/station-submission'
import { type SuggestionInput, validateSuggestionInput } from '@/domain/suggestion'
import {
  submitNewStationForUi,
  submitStationReportForUi,
  submitSuggestionForUi,
} from '@/server/services/community.server'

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
