// When the tip check may offer the home screen: with the second, third and fourth tip somebody checks, and then never again. Saying no ends it
// at once (lib/install.ts). Pure, tested in lib/shared.test.ts.

/** Counting stops here: the site doesn't need to know more. */
export const MOST_COUNTED = 4;

export const tipsBefore = (saved: string | null): number => (/^[1-4]$/.test(saved ?? '') ? Number(saved) : 0);
export const mayOffer = (before: number): boolean => before >= 1 && before < MOST_COUNTED;
