import { AlertCircle } from 'lucide-react'

export function FormError({ message }: { message: string }) {
  return (
    <p
      role="alert"
      className="flex items-start gap-2 rounded-sm border border-fg/40 bg-surface-2 px-3 py-2 font-mono text-xs text-fg"
    >
      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </p>
  )
}
