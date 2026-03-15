import { Action, ActionPanel, getPreferenceValues, Icon, List, showToast, Toast } from "@raycast/api";
import { useState } from "react";
import { getClient, handleError } from "./lib/parallel";

interface CommandPreferences {
  searchMode: "one-shot" | "agentic" | "fast";
  maxResults: string;
}

interface SearchResult {
  title: string;
  url: string;
  domain?: string;
  publishDate?: string;
  excerpts?: string[];
}

function resultToMarkdown(result: SearchResult): string {
  const lines: string[] = [];
  if (result.title) lines.push(`# ${result.title}`);
  if (result.url) lines.push(`**URL:** ${result.url}`);
  if (result.publishDate) lines.push(`**Published:** ${result.publishDate}`);
  if (result.excerpts && result.excerpts.length > 0) {
    lines.push("", "## Excerpts", "");
    result.excerpts.forEach((excerpt) => lines.push(`> ${excerpt}`, ""));
  }
  return lines.join("\n");
}

function allResultsToMarkdown(results: SearchResult[]): string {
  return results
    .map((r) => `## ${r.title}\n**URL:** ${r.url}\n${r.excerpts ? r.excerpts.map((e) => `> ${e}`).join("\n") : ""}`)
    .join("\n\n---\n\n");
}

export default function SearchCommand(props: { arguments: { query?: string } }) {
  const initialQuery = props.arguments.query ?? "";
  const preferences = getPreferenceValues<CommandPreferences>();

  const [searchText, setSearchText] = useState(initialQuery);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  async function runSearch(query: string) {
    if (!query.trim()) return;

    setIsLoading(true);
    setHasSearched(true);

    try {
      const client = getClient();
      const response = await client.beta.search({
        objective: query,
        mode: preferences.searchMode ?? "one-shot",
        max_results: parseInt(preferences.maxResults, 10) || 10,
      } as Parameters<typeof client.beta.search>[0]);

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const raw: any[] = (response as any).results ?? [];
      const mapped: SearchResult[] = raw.map((r) => ({
        title: r.title ?? r.url ?? "Untitled",
        url: r.url ?? "",
        domain: r.url ? new URL(r.url).hostname.replace(/^www\./, "") : undefined,
        publishDate: r.publish_date ?? r.publishDate ?? undefined,
        excerpts: Array.isArray(r.excerpts)
          ? r.excerpts
          : r.excerpt
            ? [r.excerpt]
            : r.content
              ? [r.content.slice(0, 400)]
              : [],
      }));

      setResults(mapped);
    } catch (error) {
      await handleError(error);
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <List
      isLoading={isLoading}
      isShowingDetail={results.length > 0}
      searchBarPlaceholder="Search the web with AI…"
      searchText={searchText}
      onSearchTextChange={setSearchText}
      throttle={false}
      actions={
        <ActionPanel>
          <Action title="Search" icon={Icon.MagnifyingGlass} onAction={() => runSearch(searchText)} />
        </ActionPanel>
      }
    >
      {results.length === 0 && !isLoading && (
        <List.EmptyView
          icon={Icon.MagnifyingGlass}
          title={hasSearched ? "No Results" : "Search the Web"}
          description={
            hasSearched ? "No results found. Try a different query." : "Type a query and press Enter to search."
          }
          actions={
            <ActionPanel>
              <Action title="Search" icon={Icon.MagnifyingGlass} onAction={() => runSearch(searchText)} />
            </ActionPanel>
          }
        />
      )}

      {results.map((result, index) => (
        <List.Item
          key={index}
          title={result.title}
          subtitle={result.domain}
          accessories={result.publishDate ? [{ text: result.publishDate, icon: Icon.Calendar }] : []}
          detail={<List.Item.Detail markdown={resultToMarkdown(result)} />}
          actions={
            <ActionPanel>
              <Action.OpenInBrowser url={result.url} title="Open in Browser" />
              <Action.CopyToClipboard
                content={result.url}
                title="Copy URL"
                shortcut={{ modifiers: ["cmd"], key: "." }}
              />
              {result.excerpts && result.excerpts.length > 0 && (
                <Action.CopyToClipboard
                  content={result.excerpts.join("\n\n")}
                  title="Copy Excerpts"
                  shortcut={{ modifiers: ["cmd", "shift"], key: "c" }}
                />
              )}
              <Action.CopyToClipboard
                content={allResultsToMarkdown(results)}
                title="Copy All Results as Markdown"
                shortcut={{ modifiers: ["cmd", "opt"], key: "c" }}
              />
              <Action
                title="New Search"
                icon={Icon.MagnifyingGlass}
                shortcut={{ modifiers: ["cmd"], key: "r" }}
                onAction={() => {
                  setResults([]);
                  setSearchText("");
                  setHasSearched(false);
                }}
              />
            </ActionPanel>
          }
        />
      ))}
    </List>
  );
}

export async function onSearchTextChange(query: string) {
  await showToast({ style: Toast.Style.Animated, title: `Searching for "${query}"…` });
}
