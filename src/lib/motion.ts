/*
 * Motion tokens for Framer Motion (spec 0019). Mirrors --duration-* and --ease-* in src/styles/tokens.css;
 * change both together. Durations are in seconds, easings are cubic bezier control points.
 */
export const motionTokens = {
  duration: { fast: 0.12, base: 0.2, slow: 0.32 },
  ease: {
    standard: [0.2, 0, 0, 1],
    enter: [0, 0, 0, 1],
    exit: [0.3, 0, 1, 1],
  },
} as const satisfies {
  duration: Record<string, number>
  ease: Record<string, readonly [number, number, number, number]>
}

/** Default transition for app motion: base duration, standard easing. */
export const defaultTransition = { duration: motionTokens.duration.base, ease: motionTokens.ease.standard }
