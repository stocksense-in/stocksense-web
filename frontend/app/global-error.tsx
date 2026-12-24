'use client'
// Only when the frame around every page fails, so it brings its own styles and uses nothing from the site.
export default function GlobalError() {
  return (
    <html lang="en">
      <body style={{ fontFamily: 'system-ui, sans-serif', maxWidth: 560, margin: '15vh auto', padding: '0 20px', lineHeight: 1.5 }}>
        <title>StockSense stopped working</title>
        <h1>StockSense stopped working</h1>
        <p>Something went wrong on our side. What you saved in this browser is still there.</p>
        <button onClick={() => window.location.reload()} style={{ font: 'inherit', padding: '10px 18px' }}>Load it again</button>
      </body>
    </html>
  )
}
