import type { ReactNode } from "react"
import { LEGAL } from "@/lib/legal"

/** Shared layout for the privacy and terms pages (spec 0035 AC-1). */
export function LegalPage({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return (
    <article className="bg-bg px-4 pb-24 pt-[calc(var(--header-height)+48px)] text-text sm:px-6">
      <div className="mx-auto max-w-[68ch]">
        <h1 className="text-h1 font-semibold">{title}</h1>
        <p className="mt-2 text-small text-text-muted">Last updated {LEGAL.lastUpdated}</p>
        <p className="mt-6 text-body text-text-muted">{intro}</p>
        <div className="mt-10 space-y-10 [&_h2]:text-h4 [&_h2]:font-semibold [&_li]:mt-2 [&_p]:mt-3 [&_p]:text-body [&_p]:text-text-muted [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-6 [&_ul]:text-body [&_ul]:text-text-muted [&_a]:text-accent-text [&_a]:underline [&_a]:underline-offset-4 hover:[&_a]:decoration-2">
          {children}
        </div>
      </div>
    </article>
  )
}

/** The contact section, shown only once a contact email is set in src/lib/legal.ts (AC-4). */
export function ContactSection() {
  if (!LEGAL.contactEmail) return null
  return (
    <section>
      <h2>Contact</h2>
      <p>
        {LEGAL.operatorName} runs Apexium. Write to <a href={`mailto:${LEGAL.contactEmail}`}>{LEGAL.contactEmail}</a> with any question about these terms or your data.
      </p>
    </section>
  )
}
