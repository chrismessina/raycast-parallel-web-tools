import { Action, ActionPanel, Detail, Form, getPreferenceValues, Icon, showToast, Toast } from "@raycast/api";
import { useEffect, useRef, useState } from "react";
import { getClient, handleError } from "./lib/parallel";

interface CommandPreferences {
  processor: "lite" | "base" | "core" | "pro" | "ultra";
}

interface Citation {
  url?: string;
  title?: string;
  excerpt?: string;
}

interface ResearchResult {
  runId: string;
  processor: string;
  content: string;
  citations: Citation[];
}

function buildMarkdown(result: ResearchResult | null, isLoading: boolean, query: string): string {
  if (isLoading) return `# Researching…\n\n_Running deep research on: "${query}"_\n\nThis may take 30–120 seconds.`;
  if (!result) return "";

  const lines: string[] = [result.content || "_No content returned._"];

  if (result.citations.length > 0) {
    lines.push("", "---", "", "## Sources", "");
    result.citations.forEach((c, i) => {
      const label = c.title || c.url || `Source ${i + 1}`;
      lines.push(`${i + 1}. **${label}**`);
      if (c.url && c.url !== c.title) lines.push(`   - ${c.url}`);
      if (c.excerpt) lines.push(`   > ${c.excerpt}`);
    });
  }

  return lines.join("\n");
}

function extractCitations(basis: unknown[]): Citation[] {
  if (!Array.isArray(basis)) return [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return basis.flatMap((b: any) => {
    const sources = b.sources ?? b.citations ?? b.references ?? [];
    if (!Array.isArray(sources)) return [];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return sources.map((s: any) => ({
      url: s.url ?? undefined,
      title: s.title ?? undefined,
      excerpt: s.excerpt ?? s.text ?? undefined,
    }));
  });
}

export default function ResearchCommand(props: { arguments: { query?: string } }) {
  const initialQuery = props.arguments.query ?? "";
  const preferences = getPreferenceValues<CommandPreferences>();

  const [query, setQuery] = useState(initialQuery);
  const [result, setResult] = useState<ResearchResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [showForm, setShowForm] = useState(!initialQuery);
  const abortRef = useRef<AbortController | null>(null);

  async function runResearch(researchQuery: string) {
    if (!researchQuery.trim()) {
      await showToast({ style: Toast.Style.Failure, title: "Query is required" });
      return;
    }

    abortRef.current?.abort();
    abortRef.current = new AbortController();

    setIsLoading(true);
    setShowForm(false);
    setResult(null);

    const toast = await showToast({
      style: Toast.Style.Animated,
      title: "Researching…",
      message: `"${researchQuery}"`,
    });

    try {
      const client = getClient();
      const processor = preferences.processor ?? "core";

      const run = await client.taskRun.create({
        input: researchQuery,
        processor,
      } as Parameters<typeof client.taskRun.create>[0]);

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const runId = (run as any).run_id ?? (run as any).id ?? "";

      const response = await client.taskRun.result(runId, { timeout: 180 } as Parameters<
        typeof client.taskRun.result
      >[1]);

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const output = (response as any).output ?? response;
      let content = "";

      if (typeof output.content === "string") {
        content = output.content;
      } else if (typeof output === "string") {
        content = output;
      } else {
        content = "```json\n" + JSON.stringify(output, null, 2) + "\n```";
      }

      const basis = output.basis ?? [];
      const citations = extractCitations(basis);

      setResult({ runId, processor, content, citations });
      toast.style = Toast.Style.Success;
      toast.title = "Research Complete";
      toast.message = `${citations.length} source${citations.length !== 1 ? "s" : ""} found`;
    } catch (error) {
      if ((error as Error).name === "AbortError") return;
      toast.hide();
      await handleError(error);
      setShowForm(true);
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    if (initialQuery) {
      runResearch(initialQuery);
    }
    return () => abortRef.current?.abort();
  }, []);

  if (showForm) {
    return (
      <Form
        actions={
          <ActionPanel>
            <Action.SubmitForm
              title="Start Research"
              icon={Icon.MagnifyingGlass}
              onSubmit={(values: { query: string }) => {
                setQuery(values.query);
                runResearch(values.query);
              }}
            />
          </ActionPanel>
        }
      >
        <Form.TextField
          id="query"
          title="Research Question"
          placeholder="What are the latest developments in…"
          defaultValue={query}
          autoFocus
        />
        <Form.Description
          title="Processor"
          text={`Using "${preferences.processor ?? "core"}" processor. Change in command preferences.`}
        />
      </Form>
    );
  }

  const markdown = buildMarkdown(result, isLoading, query);

  return (
    <Detail
      isLoading={isLoading}
      markdown={markdown}
      metadata={
        result && !isLoading ? (
          <Detail.Metadata>
            <Detail.Metadata.Label title="Processor" text={result.processor} />
            <Detail.Metadata.Label title="Run ID" text={result.runId} />
            <Detail.Metadata.Label title="Sources" text={String(result.citations.length)} />
          </Detail.Metadata>
        ) : undefined
      }
      actions={
        <ActionPanel>
          {result && (
            <>
              <Action.CopyToClipboard content={result.content} title="Copy Result" icon={Icon.Clipboard} />
              {result.citations.length > 0 && (
                <Action.CopyToClipboard
                  content={result.citations
                    .map((c) => `${c.title ?? c.url}\n${c.url ?? ""}\n${c.excerpt ?? ""}`)
                    .join("\n\n")}
                  title="Copy Citations"
                  shortcut={{ modifiers: ["cmd", "shift"], key: "c" }}
                />
              )}
            </>
          )}
          <Action
            title="New Research"
            icon={Icon.ArrowLeft}
            shortcut={{ modifiers: ["cmd"], key: "r" }}
            onAction={() => {
              abortRef.current?.abort();
              setResult(null);
              setShowForm(true);
            }}
          />
        </ActionPanel>
      }
    />
  );
}
