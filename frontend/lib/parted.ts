// Apart from lib/shareActions.ts, whose words only the dividends tab needs: this one is wanted as the page opens.
/**
 * Whether the prices on a chart fall because a part of the company left: Vedanta's "−62% over the past year" was that, not a loss.
 * A small step says nothing either way (the part was small, or the prices are adjusted), and then the change stays.
 */
export function partedInChart(points: { t: number; close: number }[], splitUp: string | null | undefined): boolean {
  if (!splitUp) return false;
  const day = Date.parse(`${splitUp}T12:00:00+05:30`) / 1000, week = 7 * 86_400; // five years are drawn by the week, each dated by its start or its end
  return points.some((p, i) => i > 0 && Math.abs(p.t - day) <= week && p.close < 0.85 * points[i - 1].close);
}
