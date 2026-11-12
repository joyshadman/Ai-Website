/*
 * Landing page copy (spec 0021, *Page copy*). Used word for word; change the spec first.
 * Functions take the numbers from /api/config/public; `null` means not loaded (or failed),
 * which returns the wording without numbers.
 */
import type { PublicConfig } from "./usePublicConfig"

export const PROMPT_MAX = 2000
export const PROMPT_COUNTER_FROM = 1800
export const PROMPT_WARN_FROM = 1950

export const heroCopy = {
  title: "Describe a website. Get a real one.",
  subline:
    "Apexium builds the first version with free AI models. You change anything on a visual canvas, then publish it with one click.",
  label: "Describe your site",
  placeholder: "Describe the site you want. Who is it for, and what should it show?",
  button: "Generate",
  loading: "Creating project",
  projectsLink: "Continue to your projects",
  storageFallback: "Sign in to create your site",
  createFallback: "Couldn't create your project. Try again.",
}

export const creditHint = (c: PublicConfig | null) =>
  c ? `Each site uses ${c.generationCost} credits. Your credits refill to ${c.dailyCredits} every day.` : ""

export const chips = [
  {
    label: "Photographer portfolio",
    prompt: "A portfolio for a wedding photographer, with a gallery, packages and prices, and a contact form.",
  },
  {
    label: "Coffee shop",
    prompt: "A landing page for a neighborhood coffee shop, with the menu, opening hours, and a map.",
  },
  {
    label: "SaaS homepage",
    prompt:
      "A homepage for a SaaS app that helps small teams track invoices, with features, pricing, and a sign up button.",
  },
  {
    label: "Hiking blog",
    prompt: "A personal blog about hiking, with recent posts, an about section, and a newsletter sign up.",
  },
] as const

export const howCopy = {
  title: "From a sentence to a live site",
  line: "Three steps, and you stay in control of each one.",
  steps: [
    { key: "describe", title: "Describe it", body: "Write what the site is for and who it's for. A sentence is enough to start." },
    {
      key: "edit",
      title: "Shape it on the canvas",
      body: "Click any text to change it, drag and resize sections, or ask the AI for changes in plain words.",
    },
    { key: "publish", title: "Publish it", body: "Put it online with one click and share the link." },
  ],
} as const

export const examplesCopy = {
  title: "Made with Apexium",
  line: "Real sites, each started from a single prompt.",
  link: "View site",
}

export const featuresCopy = (c: PublicConfig | null) => ({
  title: "What you get",
  items: [
    { key: "models", title: "Free AI models", body: "Sites are generated with free models, with a fallback when one is busy." },
    { key: "editor", title: "A real visual editor", body: "Edit text in place, drag, and resize. No code needed." },
    { key: "publish", title: "One click publish", body: "Your site goes live at its own link." },
    {
      key: "credits",
      title: "Daily free credits",
      body: c
        ? `Your balance refills to ${c.dailyCredits} every day at midnight UTC.`
        : "Your credits refill every day at midnight UTC.",
    },
  ],
})

export const faqCopy = (c: PublicConfig | null) => ({
  title: "Questions",
  items: [
    {
      q: "Is Apexium free?",
      a: c
        ? `Yes. Your credits refill to ${c.dailyCredits} every day, and each new site uses ${c.generationCost}. Paid plans come later.`
        : "Yes. Your credits refill every day. Paid plans come later.",
    },
    {
      q: "What happens when I run out of credits?",
      a: c
        ? `Your credits refill at midnight UTC. New sites and AI changes use credits, and you can start up to ${c.dailyStartLimit} a day. Editing on the canvas doesn't use credits, so you can keep working on your sites.`
        : "Your credits refill at midnight UTC. New sites and AI changes use credits. Editing on the canvas doesn't use credits, so you can keep working on your sites.",
    },
    {
      q: "Can I change what the AI makes?",
      a: "Yes. Every part of the site is editable on the canvas, and you can ask the AI for changes in plain words.",
    },
    {
      q: "Who can see my site?",
      a: "Only you, until you publish it. A published site gets a public link and can appear in the community gallery.",
    },
    { q: "Do I need to know how to code?", a: "No. You describe the site, then click and drag to change it." },
  ],
})

export const ctaCopy = {
  title: "Start with a sentence",
  line: "It's free, and your first site is a prompt away.",
  button: "Describe your site",
}
