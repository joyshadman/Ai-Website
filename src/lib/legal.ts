/*
 * Who runs Apexium, for the privacy and terms pages (spec 0035). Fill these in before launch.
 * While `contactEmail` is empty, the pages hide their contact section.
 *
 * Consent rule (spec 0035 AC-5): Apexium sets no optional cookies or trackers today, so there is no
 * consent banner. Anything optional (analytics, ads, session replay) must ship with a banner that
 * blocks it until the visitor agrees, and a footer link to change the choice later.
 */
export const LEGAL = {
  operatorName: "Apexium AI",
  contactEmail: "",
  lastUpdated: "2026-11-12",
} as const
