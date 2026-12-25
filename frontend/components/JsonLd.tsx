import { jsonForHtml } from '@/lib/seo';

/** Structured data, read by search engines and never run. */
export const JsonLd = ({ data }: { data: object }) => <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonForHtml(data) }} />;
