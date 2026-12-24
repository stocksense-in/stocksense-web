/** The classic look's typefaces, from Google. Only people who chose that look fetch them: as the first line of
 *  globals.css they held up every page of the new one, and told Google about each visitor. */
export function ClassicFonts() {
  // eslint-disable-next-line @next/next/no-page-custom-font -- there is no document file in the app router; React puts it in the head
  return <link rel="stylesheet" precedence="default" href="https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,700;0,800;0,900;1,700;1,800&family=DM+Sans:ital,wght@0,300;0,400;0,500;0,600;1,300&family=JetBrains+Mono:wght@400;500&display=swap" />;
}
