import { Link } from "react-router-dom"
import { ChevronDown, Coins, Cpu, MousePointerClick, Rocket } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ProductShot } from "./ProductShot"
import { ctaCopy, examplesCopy, faqCopy, featuresCopy, howCopy } from "./copy"
import { EXAMPLES } from "./examples"
import type { PublicConfig } from "./usePublicConfig"

/* The sections below the hero (spec 0021 AC-9), in the spec's order. */

function SectionHeader({ id, title, line }: { id: string; title: string; line?: string }) {
  return (
    <div className="mx-auto mb-12 max-w-2xl text-center">
      <h2 id={id} className="text-h2 font-semibold text-text">
        {title}
      </h2>
      {line && <p className="mt-3 text-body text-text-muted">{line}</p>}
    </div>
  )
}

const STEP_ALTS: Record<string, string> = {
  describe: "The Apexium prompt box with a description of a coffee shop site typed in",
  edit: "The Apexium editor with a section of a generated site selected on the canvas",
  publish: "The Apexium publish dialog with the live link of a site",
}

export function HowItWorks() {
  return (
    <section aria-labelledby="how-title" className="px-6 py-24">
      <div className="mx-auto max-w-6xl">
        <SectionHeader id="how-title" title={howCopy.title} line={howCopy.line} />
        <ol className="grid gap-8 md:grid-cols-3">
          {howCopy.steps.map((step, i) => (
            <li key={step.key} className="flex flex-col gap-5">
              <ProductShot
                name={`step-${step.key}`}
                alt={STEP_ALTS[step.key]}
                width={800}
                height={600}
                sizes="(min-width: 768px) 33vw, 100vw"
              />
              <div>
                <p className="font-mono text-caption font-semibold text-accent-text">0{i + 1}</p>
                <h3 className="mt-1 text-h4 font-semibold text-text">{step.title}</h3>
                <p className="mt-2 text-body text-text-muted">{step.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

export function Examples() {
  // Curated at capture time (spec 0021). Hidden until the engineer's chosen sites are captured.
  if (EXAMPLES.length === 0) return null
  return (
    <section aria-labelledby="examples-title" className="px-6 py-24">
      <div className="mx-auto max-w-6xl">
        <SectionHeader id="examples-title" title={examplesCopy.title} line={examplesCopy.line} />
        <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {EXAMPLES.map(ex => (
            <li key={ex.projectId} className="group relative flex flex-col overflow-hidden rounded-lg border border-border bg-raised shadow-sm transition-shadow duration-base ease-standard hover:shadow-lg has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-accent-text">
              <img
                src={`/landing/examples/${ex.slug}.webp`}
                alt={`The first screen of ${ex.title}, a site made with Apexium`}
                width={ex.width}
                height={ex.height}
                sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                loading="lazy"
                decoding="async"
                className="block h-auto w-full border-b border-border"
              />
              <div className="flex flex-1 flex-col gap-2 p-5">
                <h3 className="text-h4 font-semibold text-text">{ex.title}</h3>
                <p className="line-clamp-2 text-small text-text-muted">{ex.prompt}</p>
                <Link
                  to={`/preview/${ex.projectId}`}
                  className="mt-auto pt-2 text-small font-medium text-accent-text outline-none after:absolute after:inset-0 after:rounded-lg"
                >
                  {examplesCopy.link}
                  <span className="sr-only">: {ex.title}</span>
                </Link>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

const FEATURE_ICONS = { models: Cpu, editor: MousePointerClick, publish: Rocket, credits: Coins } as const

export function Features({ config }: { config: PublicConfig | null }) {
  const copy = featuresCopy(config)
  return (
    <section aria-labelledby="features-title" className="border-y border-border bg-surface px-6 py-24">
      <div className="mx-auto max-w-6xl">
        <SectionHeader id="features-title" title={copy.title} />
        <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {copy.items.map(item => {
            const Icon = FEATURE_ICONS[item.key as keyof typeof FEATURE_ICONS]
            return (
              <li key={item.key} className="rounded-lg border border-border bg-raised p-6">
                <span aria-hidden="true" className="grid size-10 place-items-center rounded-md bg-accent-subtle text-accent-text">
                  <Icon className="size-5" />
                </span>
                <h3 className="mt-5 text-h4 font-semibold text-text">{item.title}</h3>
                <p className="mt-2 text-small text-text-muted">{item.body}</p>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}

export function Faq({ config }: { config: PublicConfig | null }) {
  const copy = faqCopy(config)
  return (
    <section aria-labelledby="faq-title" className="px-6 py-24">
      <div className="mx-auto max-w-3xl">
        <SectionHeader id="faq-title" title={copy.title} />
        <div className="divide-y divide-border rounded-lg border border-border bg-surface">
          {copy.items.map(item => (
            <details key={item.q} className="group px-5">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 rounded-sm py-4 text-body font-medium text-text outline-none focus-visible:focus-ring [&::-webkit-details-marker]:hidden">
                {item.q}
                <ChevronDown aria-hidden="true" className="size-5 shrink-0 text-text-muted transition-transform duration-base ease-standard group-open:rotate-180" />
              </summary>
              <p className="pb-5 text-body text-text-muted">{item.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  )
}

export function ClosingCta({ onStart }: { onStart: () => void }) {
  return (
    <section aria-labelledby="cta-title" className="px-6 pb-28 pt-8">
      <div className="mx-auto flex max-w-4xl flex-col items-center rounded-xl border border-border bg-accent-subtle px-6 py-16 text-center">
        <h2 id="cta-title" className="text-h2 font-semibold text-text">
          {ctaCopy.title}
        </h2>
        <p className="mt-3 text-body text-text-muted">{ctaCopy.line}</p>
        <Button size="lg" className="mt-8" onClick={onStart}>
          {ctaCopy.button}
        </Button>
      </div>
    </section>
  )
}
