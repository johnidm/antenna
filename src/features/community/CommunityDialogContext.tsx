import { createContext, type ReactNode, useCallback, useContext, useMemo, useState } from 'react'
import type { StationReportReason } from '@/domain/report'
import type { Station } from '@/domain/station'
import { ReportStationDialog } from '@/features/community/components/ReportStationDialog'
import { SubmitStationDialog } from '@/features/community/components/SubmitStationDialog'
import { SuggestionDialog } from '@/features/community/components/SuggestionDialog'

type ActiveCommunityDialog =
  | {
      type: 'report'
      station: Station
      defaultReason?: StationReportReason
    }
  | {
      type: 'submit'
    }
  | {
      type: 'suggestion'
    }

type CommunityDialogContextValue = {
  isOpen: boolean
  openReportDialog: (station: Station, defaultReason?: StationReportReason) => void
  openSubmitStationDialog: () => void
  openSuggestionDialog: () => void
  closeDialog: () => void
}

const CommunityDialogContext = createContext<CommunityDialogContextValue | null>(null)

export function CommunityDialogProvider({ children }: { children: ReactNode }) {
  const [activeDialog, setActiveDialog] = useState<ActiveCommunityDialog | null>(null)

  const openReportDialog = useCallback((station: Station, defaultReason?: StationReportReason) => {
    setActiveDialog({ type: 'report', station, defaultReason })
  }, [])

  const openSubmitStationDialog = useCallback(() => {
    setActiveDialog({ type: 'submit' })
  }, [])

  const openSuggestionDialog = useCallback(() => {
    setActiveDialog({ type: 'suggestion' })
  }, [])

  const closeDialog = useCallback(() => {
    setActiveDialog(null)
  }, [])

  const value = useMemo<CommunityDialogContextValue>(
    () => ({
      isOpen: activeDialog !== null,
      openReportDialog,
      openSubmitStationDialog,
      openSuggestionDialog,
      closeDialog,
    }),
    [activeDialog, openReportDialog, openSubmitStationDialog, openSuggestionDialog, closeDialog],
  )

  return (
    <CommunityDialogContext.Provider value={value}>
      {children}
      {activeDialog?.type === 'report' && (
        <ReportStationDialog
          station={activeDialog.station}
          defaultReason={activeDialog.defaultReason}
          onClose={closeDialog}
        />
      )}
      {activeDialog?.type === 'submit' && <SubmitStationDialog onClose={closeDialog} />}
      {activeDialog?.type === 'suggestion' && <SuggestionDialog onClose={closeDialog} />}
    </CommunityDialogContext.Provider>
  )
}

export function useOptionalCommunityDialog(): CommunityDialogContextValue | null {
  return useContext(CommunityDialogContext)
}
