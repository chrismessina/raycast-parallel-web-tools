import { Action, ActionPanel, Detail, Form, Icon, showToast, Toast } from "@raycast/api";
import { useEffect, useState } from "react";
import { getClient, handleError } from "./lib/parallel";

interface ExtractResult {
  url: string;
  title?: string;
  publishDate?: string;
  extractId?: string;
  content: string;
}

function buildMarkdown(result: ExtractResult | null, isLoading: boolean): string {
  if (isLoading) return "Extracting content…";
  if (!result) return "";
  return result.content || "_No content extracted._";
}

export default function ExtractCommand(props: { arguments: { url: string } }) {
  const urlArg = props.arguments.url ?? "";

  const [url, setUrl] = useState(urlArg);
  const [objective, setObjective] = useState("");
  const [result, setResult] = useState<ExtractResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [showForm, setShowForm] = useState(!urlArg);

  async function runExtract(targetUrl: string, targetObjective?: string) {
    if (!targetUrl.trim()) {
      await showToast({ style: Toast.Style.Failure, title: "URL is required" });
      return;
    }

    setIsLoading(true);
    setShowForm(false);

    try {
      const client = getClient();
      const response = await client.beta.extract({
        urls: [targetUrl],
        full_content: true,
        ...(targetObjective ? { objective: targetObjective } : {}),
      } as Parameters<typeof client.beta.extract>[0]);

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const raw: any = response as any;
      const results = raw.results ?? [];
      const errors = raw.errors ?? [];

      if (errors.length > 0) {
        const firstError = errors[0];
        await showToast({
          style: Toast.Style.Failure,
          title: "Extraction Failed",
          message: firstError.message ?? firstError.error ?? String(firstError),
        });
        setShowForm(true);
        return;
      }

      if (results.length === 0) {
        await showToast({ style: Toast.Style.Failure, title: "No content extracted" });
        setShowForm(true);
        return;
      }

      const r = results[0];
      setResult({
        url: targetUrl,
        title: r.title ?? undefined,
        publishDate: r.publish_date ?? r.publishDate ?? undefined,
        extractId: r.id ?? undefined,
        content: r.full_content ?? r.content ?? r.markdown ?? "",
      });
    } catch (error) {
      await handleError(error);
      setShowForm(true);
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    if (urlArg) {
      runExtract(urlArg);
    }
  }, []);

  if (showForm) {
    return (
      <Form
        actions={
          <ActionPanel>
            <Action.SubmitForm
              title="Extract Content"
              icon={Icon.Download}
              onSubmit={(values: { url: string; objective: string }) => {
                setUrl(values.url);
                setObjective(values.objective);
                runExtract(values.url, values.objective || undefined);
              }}
            />
          </ActionPanel>
        }
      >
        <Form.TextField id="url" title="URL" placeholder="https://example.com/article" defaultValue={url} autoFocus />
        <Form.TextField
          id="objective"
          title="Focus (optional)"
          placeholder="e.g. pricing information"
          defaultValue={objective}
        />
      </Form>
    );
  }

  const markdown = buildMarkdown(result, isLoading);

  return (
    <Detail
      isLoading={isLoading}
      markdown={markdown}
      metadata={
        result && !isLoading ? (
          <Detail.Metadata>
            {result.title && <Detail.Metadata.Label title="Title" text={result.title} />}
            <Detail.Metadata.Link title="URL" target={result.url} text={result.url} />
            {result.publishDate && <Detail.Metadata.Label title="Published" text={result.publishDate} />}
            {result.extractId && <Detail.Metadata.Label title="Extract ID" text={result.extractId} />}
          </Detail.Metadata>
        ) : undefined
      }
      actions={
        <ActionPanel>
          {result && (
            <>
              <Action.CopyToClipboard content={result.content} title="Copy as Markdown" icon={Icon.Clipboard} />
              <Action.CopyToClipboard
                content={result.url}
                title="Copy URL"
                shortcut={{ modifiers: ["cmd"], key: "." }}
              />
              <Action.OpenInBrowser
                url={result.url}
                title="Open Original in Browser"
                shortcut={{ modifiers: ["cmd"], key: "o" }}
              />
            </>
          )}
          <Action
            title="Extract Another URL"
            icon={Icon.ArrowLeft}
            shortcut={{ modifiers: ["cmd"], key: "r" }}
            onAction={() => {
              setResult(null);
              setShowForm(true);
            }}
          />
        </ActionPanel>
      }
    />
  );
}
