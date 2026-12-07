import { createServerFn } from '@tanstack/react-start'
import { validateStationReportInput } from '@/domain/report'
import { validateStationSubmissionInput } from '@/domain/station-submission'
import { validateSuggestionInput } from '@/domain/suggestion'
import {
  submitNewStationForUi,
  submitStationReportForUi,
  submitSuggestionForUi,
} from '@/server/services/community.server'

export const submitStationReport = createServerFn({ method: 'POST' })
  .validator(validateStationReportInput)
  .handler(async ({ data }) => {
    return submitStationReportForUi(data)
  })

export const submitNewStation = createServerFn({ method: 'POST' })
  .validator(validateStationSubmissionInput)
  .handler(async ({ data }) => {
    return submitNewStationForUi(data)
  })

export const submitSuggestion = createServerFn({ method: 'POST' })
  .validator(validateSuggestionInput)
  .handler(async ({ data }) => {
    return submitSuggestionForUi(data)
  })
