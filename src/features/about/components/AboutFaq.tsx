import { buildAboutFaq } from '@/features/about/faq'

export function AboutFaq({ count }: { count: number }) {
  const items = buildAboutFaq(count)

  return (
    <section className="mb-12">
      <header className="mb-5 flex items-end justify-between gap-4 border-b border-border pb-3">
        <h2 className="font-mono text-base font-semibold tracking-tight text-fg sm:text-lg">FAQ</h2>
        <span className="font-mono text-[11px] uppercase tracking-widest text-fg-muted">
          Questions
        </span>
      </header>

      <dl className="space-y-5">
        {items.map((item) => (
          <div key={item.question}>
            <dt className="text-base font-semibold text-fg">{item.question}</dt>
            <dd className="mt-1 text-sm leading-relaxed text-fg-muted">{item.answer}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
