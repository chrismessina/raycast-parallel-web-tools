import { Detail } from "@raycast/api";

export interface Citation {
  url?: string;
  title?: string;
  excerpt?: string;
}

interface CitationListProps {
  citations: Citation[];
}

/**
 * Renders citations as Detail.Metadata entries.
 * Use inside a <Detail.Metadata> block.
 */
export function CitationList({ citations }: CitationListProps) {
  if (citations.length === 0) return null;

  return (
    <>
      <Detail.Metadata.Separator />
      <Detail.Metadata.Label title="Sources" text={`${citations.length}`} />
      {citations.map((c, i) => {
        const label = c.title || `Source ${i + 1}`;
        if (c.url) {
          return <Detail.Metadata.Link key={i} title={label} target={c.url} text={c.url} />;
        }
        return <Detail.Metadata.Label key={i} title={label} text={c.excerpt ?? ""} />;
      })}
    </>
  );
}
