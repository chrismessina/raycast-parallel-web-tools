# Raycast Extension: Parallel Web Tools — Implementation Plan

## Overview

Build a Raycast extension that wraps the [Parallel API](https://docs.parallel.ai) using the official [`parallel-web` TypeScript SDK](https://github.com/parallel-web/parallel-sdk-typescript). The extension provides AI-powered web search, content extraction, deep research, and entity discovery — all accessible from the Raycast launcher.

## Architecture

```text
raycast-parallel-web-tools/
├── src/
│   ├── search.tsx          # Search Web command
│   ├── extract.tsx         # Extract URL Content command
│   ├── research.tsx        # Deep Research command
│   ├── findall.tsx         # Find Entities command
│   ├── lib/
│   │   └── parallel.ts     # SDK client singleton + shared helpers
│   └── components/
│       └── CitationList.tsx # Reusable citation/source display
├── assets/
│   └── extension-icon.png  # Already exists
├── package.json            # Updated with commands, prefs, dependencies
└── tsconfig.json           # Already configured
```

## Dependencies

Add to `package.json`:

```json
{
  "dependencies": {
    "@raycast/api": "^1.104.9",
    "@raycast/utils": "^1.17.0",
    "parallel-web": "^0.3.2"
  }
}
```

## Step 1: Extension Configuration (`package.json`)

Update `package.json` with preferences and commands:

- **Global preference**: `apiKey` (type: `password`, required) — the user's `PARALLEL_API_KEY`
- **Commands**:

| Command    | Title               | Mode   | Arguments                | Description                      |
| ---------- | ------------------- | ------ | ------------------------ | -------------------------------- |
| `search`   | Search Web          | `view` | `query` (text, optional) | AI-powered web search            |
| `extract`  | Extract URL Content | `view` | `url` (text, required)   | Extract clean content from a URL |
| `research` | Deep Research       | `view` | `query` (text, optional) | Run deep research on a question  |
| `findall`  | Find Entities       | `view` | `query` (text, optional) | Discover entities from the web   |

- **Per-command preferences** (where applicable):
  - `search`: `searchMode` dropdown (`one-shot` / `agentic` / `fast`), `maxResults` textfield (default: 10)
  - `research`: `processor` dropdown (`lite` / `base` / `core` / `pro` / `ultra`)

## Step 2: SDK Client Helper (`src/lib/parallel.ts`)

Create a shared module that:

- Reads the API key from Raycast preferences via `getPreferenceValues()`
- Instantiates and exports a singleton `Parallel` client
- Provides helper functions for error handling (map SDK errors to user-friendly toast messages)
- Exports types re-used across commands

```typescript
import Parallel from "parallel-web";
import { getPreferenceValues } from "@raycast/api";

let _client: Parallel | null = null;

export function getClient(): Parallel {
  if (!_client) {
    const { apiKey } = getPreferenceValues<{ apiKey: string }>();
    _client = new Parallel({ apiKey });
  }
  return _client;
}
```

## Step 3: Search Web Command (`src/search.tsx`)

**UX flow:**

1. User launches command, types a natural language query
2. Calls `client.beta.search({ objective: query, mode, max_results })`
3. Results displayed in a `List` view

**UI structure:**

- `List` with `isLoading` state and `searchBarPlaceholder`
- Each `List.Item` shows:
  - **Title**: Result title
  - **Subtitle**: URL domain
  - **Accessories**: Publish date (if available)
  - **Detail panel** (`List.Item.Detail`): Excerpts rendered as markdown
- **Actions**: Open in Browser, Copy URL, Copy Excerpts, Copy All Results as Markdown

**Key SDK call:**

```typescript
const result = await client.beta.search({
  objective: query,
  mode: preferences.searchMode || "one-shot",
  max_results: parseInt(preferences.maxResults) || 10,
});
// result.results: WebSearchResult[]
```

## Step 4: Extract URL Content Command (`src/extract.tsx`)

**UX flow:**

1. User enters a URL (via argument or text field)
2. Calls `client.beta.extract({ urls: [url], full_content: true })`
3. Extracted markdown displayed in a `Detail` view

**UI structure:**

- `Detail` view with `isLoading`
- **Markdown body**: Full extracted content
- **Metadata sidebar**: URL, title, publish date, extract ID
- **Actions**: Copy as Markdown, Copy URL, Open Original in Browser

**Key SDK call:**

```typescript
const result = await client.beta.extract({
  urls: [url],
  full_content: true,
  objective: objective || undefined, // optional focus
});
// result.results[0].full_content: string (markdown)
```

**Extras:**

- Support optional `objective` text field to focus extraction
- Handle errors (404, blocked URLs) with user-friendly toasts showing `result.errors`

## Step 5: Deep Research Command (`src/research.tsx`)

**UX flow:**

1. User types a research question
2. Creates a task run: `client.taskRun.create({ input, processor })`
3. Immediately shows loading state with "Researching..." toast
4. Polls for result: `client.taskRun.result(runId)` (this blocks until completion)
5. Displays result in `Detail` view with citations

**UI structure:**

- `Detail` view with `isLoading=true` during research
- **Markdown body**: Research output (text or structured JSON rendered as markdown)
- **Metadata sidebar**: Processor used, run ID, citations count
- **Actions**: Copy Result, Copy Citations, Open Citation URLs

**Key SDK call:**

```typescript
// Step 1: Create run
const run = await client.taskRun.create({
  input: query,
  processor: preferences.processor || "core",
});

// Step 2: Get result (blocks until complete)
const result = await client.taskRun.result(run.run_id, { timeout: 120 });
// result.output.content: string or object
// result.output.basis: FieldBasis[] (citations + reasoning)
```

**Considerations:**

- Deep research can take 30-120+ seconds — show a progress toast
- Use `AbortController` to allow the user to cancel
- The SDK's `.result()` method blocks until completion, which is ideal

## Step 6: Find Entities Command (`src/findall.tsx`)

**UX flow:**

1. User describes entities to find (e.g., "AI startups in healthcare")
2. Calls `client.beta.findall.create({ objective, match_limit })`
3. Polls `client.beta.findall.result(findallId)` until complete
4. Displays discovered entities in a `List` view

**UI structure:**

- `List` with `isLoading` during discovery
- Each `List.Item` shows entity data (auto-schema columns)
- **Detail panel**: Full entity details as markdown
- **Actions**: Copy as JSON, Copy as CSV, Open URLs

**Key SDK call:**

```typescript
const run = await client.beta.findall.create({
  objective: query,
  match_limit: 20,
});
const result = await client.beta.findall.result(run.findall_id);
// result.matches: array of discovered entities
```

## Step 7: Citation Component (`src/components/CitationList.tsx`)

Reusable component for displaying citations/sources across Research and Search commands:

```typescript
// Renders a list of citations with URL, title, and excerpt preview
// Used in Detail.Metadata for research results
// Used in List.Item.Detail for search results
```

## Step 8: Error Handling

Centralized in `src/lib/parallel.ts`:

| SDK Error             | User Message                                                             | Action           |
| --------------------- | ------------------------------------------------------------------------ | ---------------- |
| `AuthenticationError` | "Invalid API key. Check your Parallel API key in extension preferences." | Open preferences |
| `RateLimitError`      | "Rate limit exceeded. Please wait a moment."                             | Auto-retry hint  |
| `BadRequestError`     | "Invalid request: {message}"                                             | Show details     |
| `APIConnectionError`  | "Could not connect to Parallel API."                                     | Retry option     |
| `InternalServerError` | "Parallel API error. Please try again."                                  | Retry option     |

## Implementation Order

1. **`package.json`** — Add dependencies, preferences, and all 4 commands
2. **`src/lib/parallel.ts`** — SDK client singleton + error helpers
3. **`src/search.tsx`** — Core command, validates SDK integration
4. **`src/extract.tsx`** — Straightforward synchronous API call
5. **`src/research.tsx`** — Async polling pattern
6. **`src/findall.tsx`** — Complex async + dynamic schema rendering
7. **`src/components/CitationList.tsx`** — Refactor shared citation display
8. **Polish** — Icons, keyboard shortcuts, empty states, README

## Testing Checklist

- [ ] API key preference prompts on first use
- [ ] Search returns results with titles, URLs, and excerpts
- [ ] Extract renders full markdown content from a URL
- [ ] Research handles long-running queries with loading state
- [ ] FindAll displays discovered entities with auto-schema columns
- [ ] Error states: invalid API key, rate limit, network failure
- [ ] Cancel/abort works for long-running operations
- [ ] Actions work: copy, paste, open in browser
