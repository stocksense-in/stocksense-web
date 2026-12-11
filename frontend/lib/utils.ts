export function pillClass(sig: string) {
  return sig === 'g' ? 'pill pill-g' : sig === 'gold' ? 'pill pill-gold' : sig === 'r' ? 'pill pill-r' : 'pill pill-gold';
}
