import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'

type CountryLinkProps = {
  name: string
  code: string | null
  className?: string
  title?: string
  children: ReactNode
}

/** Links to the country's page, or to the filtered explorer when it has no ISO code. */
export function CountryLink({ name, code, className, title, children }: CountryLinkProps) {
  if (!code) {
    return (
      <Link to="/" search={{ country: name }} className={className} title={title}>
        {children}
      </Link>
    )
  }

  return (
    <Link
      to="/countries/$code"
      params={{ code: code.toLowerCase() }}
      className={className}
      title={title}
    >
      {children}
    </Link>
  )
}
