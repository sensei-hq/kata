/** Weights/resistance rides inside the variant label ("Standard ·
 * Heavy") so session records keep one string; tile-art lookups strip
 * it back off via splitLoad. */
export const LOAD_OPTIONS = ['None', 'Light', 'Moderate', 'Heavy'] as const;
export type LoadOption = (typeof LOAD_OPTIONS)[number];

export function splitLoad(
  variant: string | undefined,
  fallback: string
): { form: string; load: LoadOption } {
  const v = variant ?? fallback;
  const idx = v.lastIndexOf(' · ');
  if (idx > 0) {
    const suffix = v.slice(idx + 3) as LoadOption;
    if ((LOAD_OPTIONS as readonly string[]).includes(suffix)) {
      return { form: v.slice(0, idx), load: suffix };
    }
  }
  return { form: v, load: 'None' };
}

export function composeLoad(form: string, load: string): string {
  return load === 'None' ? form : `${form} · ${load}`;
}
