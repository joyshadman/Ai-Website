/*
 * Curated example sites (spec 0021). Each is a published project captured at build time:
 * `title` is a short name you write, `prompt` is copied from the project's initial_prompt,
 * and the screenshot lives at public/landing/examples/<slug>.webp (800 × 500).
 * The section stays hidden while this list is empty.
 */
export type Example = { projectId: string; slug: string; title: string; prompt: string; width: 800; height: 500 }

// Captured 2026-11-12 from /preview/:id at 1280 × 800. Prompts are verbatim, typos included: they are real.
export const EXAMPLES: Example[] = [
  {
    projectId: "a31ee818-22f1-4a5b-b508-5cdba1228506",
    slug: "home-care-japan",
    title: "Yasashii home care",
    prompt: "generate me a website for Japanese elder people home healt care",
    width: 800,
    height: 500,
  },
  {
    projectId: "4d268e63-6c02-4247-819e-4d54b847ed2a",
    slug: "american-touring",
    title: "American Touring",
    prompt: "american touring website",
    width: 800,
    height: 500,
  },
  {
    projectId: "27933814-d6e5-4469-a4d0-8d18afd282b9",
    slug: "bangladesh-travel",
    title: "Bangladesh travel blog",
    prompt: "make me a simple webpage aritcle about bangladesh what its pros and const for treveling a blog website",
    width: 800,
    height: 500,
  },
  {
    projectId: "a4cb5334-c795-4b7f-bb25-0fc0cc01295f",
    slug: "acoustix-speaker",
    title: "AcoustiX Pro",
    prompt: "make me a speaker product page",
    width: 800,
    height: 500,
  },
]
