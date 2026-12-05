import { BookOpen } from 'lucide-react'
import { Github, Linkedin, Youtube } from '@/components/ui/BrandIcons'
import { ExternalCard } from '@/components/ui/ExternalCard'
import { LINKS } from '@/config/links'

const CONNECT_LINKS = [
  {
    href: LINKS.linkedin,
    icon: <Linkedin className="h-5 w-5" />,
    title: 'LinkedIn',
    subtitle: "Say hi — let's connect",
  },
  {
    href: LINKS.github,
    icon: <Github className="h-5 w-5" />,
    title: 'GitHub',
    subtitle: 'Source code & issues',
  },
  {
    href: LINKS.youtube,
    icon: <Youtube className="h-5 w-5" />,
    title: 'YouTube',
    subtitle: 'Channel & videos',
  },
  {
    href: LINKS.blog,
    icon: <BookOpen className="h-5 w-5" aria-hidden="true" />,
    title: 'Blog',
    subtitle: 'Articles on Medium',
  },
]

export function ConnectSection() {
  return (
    <section className="mb-12">
      <header className="mb-5 flex items-end justify-between gap-4 border-b border-border pb-3">
        <h2 className="font-mono text-base font-semibold tracking-tight text-fg sm:text-lg">
          Connect &amp; Explore
        </h2>
        <span className="font-mono text-[11px] uppercase tracking-widest text-fg-muted">
          /links
        </span>
      </header>

      <div className="grid gap-3 sm:grid-cols-2">
        {CONNECT_LINKS.map((link) => (
          <ExternalCard key={link.href} {...link} />
        ))}
      </div>
    </section>
  )
}
