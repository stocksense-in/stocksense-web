'use client'
import { Stopped } from '@/components/next/shell/Stopped'

// Loading the page again, not only drawing it again: the usual cause is a page left open across an update of the site,
// asking for a script that has been replaced.
export default function PageError() {
  return (
    <Stopped title="This page stopped working" action={<button type="button" className="nx-btn nx-btn-primary" onClick={() => window.location.reload()}>Load it again</button>}>
      Something went wrong on our side. What you saved in this browser is still there.
    </Stopped>
  )
}
