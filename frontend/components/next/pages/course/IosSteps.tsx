/** An iPhone gives a site no way to ask, so the way there is told in words. `t` is for the Hindi lessons (./language.tsx). */
export function IosSteps({ t = (line: string) => line }: { t?: (line: string) => string }) {
  return <p className="nx-note">{t('Tap the Share button (in newer versions it’s behind the three dots), then “Add to Home Screen”. Open it once while you’re online, and the lessons then work without a connection. It keeps its own progress: what you’ve done here stays in this browser.')}</p>;
}
