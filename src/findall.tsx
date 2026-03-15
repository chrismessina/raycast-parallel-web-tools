import { Action, ActionPanel, Detail, Form, Icon, List, showToast, Toast } from "@raycast/api";
import { useEffect, useRef, useState } from "react";
import { getClient, handleError } from "./lib/parallel";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Entity = Record<string, any>;

function entityToMarkdown(entity: Entity): string {
  const lines: string[] = [];
  for (const [key, value] of Object.entries(entity)) {
    if (value == null) continue;
    const label = key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
    if (typeof value === "string" && (value.startsWith("http://") || value.startsWith("https://"))) {
      lines.push(`**${label}:** [${value}](${value})`);
    } else if (typeof value === "object") {
      lines.push(`**${label}:**\n\`\`\`json\n${JSON.stringify(value, null, 2)}\n\`\`\``);
    } else {
      lines.push(`**${label}:** ${value}`);
    }
  }
  return lines.join("\n\n");
}

function entityToCSVRow(entity: Entity, headers: string[]): string {
  return headers
    .map((h) => {
      const v = entity[h];
      if (v == null) return "";
      const str = typeof v === "object" ? JSON.stringify(v) : String(v);
      return `"${str.replace(/"/g, '""')}"`;
    })
    .join(",");
}

function entitiesToCSV(entities: Entity[]): string {
  if (entities.length === 0) return "";
  const headers = Object.keys(entities[0]);
  const rows = [headers.join(","), ...entities.map((e) => entityToCSVRow(e, headers))];
  return rows.join("\n");
}

function getEntityTitle(entity: Entity): string {
  return (
    entity.name ??
    entity.title ??
    entity.company ??
    entity.organization ??
    entity.entity ??
    Object.values(entity).find((v) => typeof v === "string") ??
    "Entity"
  );
}

function getEntitySubtitle(entity: Entity): string {
  const skip = new Set(["name", "title", "company", "organization", "entity"]);
  const entry = Object.entries(entity).find(([k, v]) => !skip.has(k) && typeof v === "string" && !v.startsWith("http"));
  return entry ? String(entry[1]) : "";
}

function getEntityURL(entity: Entity): string | undefined {
  return (
    entity.url ??
    entity.website ??
    entity.link ??
    Object.values(entity).find((v) => typeof v === "string" && (v.startsWith("http://") || v.startsWith("https://")))
  );
}

export default function FindAllCommand(props: { arguments: { query?: string } }) {
  const initialQuery = props.arguments.query ?? "";

  const [query, setQuery] = useState(initialQuery);
  const [entities, setEntities] = useState<Entity[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [showForm, setShowForm] = useState(!initialQuery);
  const abortRef = useRef<AbortController | null>(null);

  async function runFindAll(searchQuery: string) {
    if (!searchQuery.trim()) {
      await showToast({ style: Toast.Style.Failure, title: "Query is required" });
      return;
    }

    abortRef.current?.abort();
    abortRef.current = new AbortController();

    setIsLoading(true);
    setShowForm(false);
    setEntities([]);

    const toast = await showToast({
      style: Toast.Style.Animated,
      title: "Discovering entities…",
      message: `"${searchQuery}"`,
    });

    try {
      const client = getClient();

      const run = await client.beta.findall.create({
        objective: searchQuery,
        match_limit: 20,
      } as Parameters<typeof client.beta.findall.create>[0]);

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const findallId = (run as any).findall_id ?? (run as any).id ?? "";

      const response = await client.beta.findall.result(findallId);

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const matches: Entity[] = (response as any).matches ?? (response as any).results ?? [];

      setEntities(matches);
      toast.style = Toast.Style.Success;
      toast.title = "Discovery Complete";
      toast.message = `${matches.length} entit${matches.length !== 1 ? "ies" : "y"} found`;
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
      runFindAll(initialQuery);
    }
    return () => abortRef.current?.abort();
  }, []);

  if (showForm) {
    return (
      <Form
        actions={
          <ActionPanel>
            <Action.SubmitForm
              title="Find Entities"
              icon={Icon.MagnifyingGlass}
              onSubmit={(values: { query: string }) => {
                setQuery(values.query);
                runFindAll(values.query);
              }}
            />
          </ActionPanel>
        }
      >
        <Form.TextField
          id="query"
          title="What to Find"
          placeholder="e.g. AI startups in healthcare"
          defaultValue={query}
          autoFocus
        />
      </Form>
    );
  }

  if (!isLoading && entities.length === 0) {
    return (
      <Detail
        markdown="# No Entities Found\n\nTry a different search query."
        actions={
          <ActionPanel>
            <Action
              title="New Search"
              icon={Icon.ArrowLeft}
              onAction={() => {
                setShowForm(true);
              }}
            />
          </ActionPanel>
        }
      />
    );
  }

  return (
    <List isLoading={isLoading} isShowingDetail={entities.length > 0} searchBarPlaceholder="Filter entities…">
      {entities.map((entity, index) => {
        const title = getEntityTitle(entity);
        const subtitle = getEntitySubtitle(entity);
        const url = getEntityURL(entity);

        return (
          <List.Item
            key={index}
            title={title}
            subtitle={subtitle}
            detail={<List.Item.Detail markdown={entityToMarkdown(entity)} />}
            actions={
              <ActionPanel>
                {url && <Action.OpenInBrowser url={url} title="Open URL" />}
                <Action.CopyToClipboard
                  content={JSON.stringify(entity, null, 2)}
                  title="Copy as JSON"
                  icon={Icon.Code}
                />
                <Action.CopyToClipboard
                  content={entitiesToCSV(entities)}
                  title="Copy All as CSV"
                  shortcut={{ modifiers: ["cmd", "shift"], key: "c" }}
                />
                <Action.CopyToClipboard
                  content={JSON.stringify(entities, null, 2)}
                  title="Copy All as JSON"
                  shortcut={{ modifiers: ["cmd", "opt"], key: "c" }}
                />
                <Action
                  title="New Search"
                  icon={Icon.ArrowLeft}
                  shortcut={{ modifiers: ["cmd"], key: "r" }}
                  onAction={() => {
                    abortRef.current?.abort();
                    setEntities([]);
                    setShowForm(true);
                  }}
                />
              </ActionPanel>
            }
          />
        );
      })}
    </List>
  );
}
