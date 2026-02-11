# CLAUDE.md

## Build

```
npm run build     # esbuild bundle → dist/extension.js
npm run watch     # rebuild on changes
npm run compile   # tsc type-check only (no emit)
```

## Architecture

- **UI**: `TextDocumentContentProvider` renders git state as a virtual document (`sugit:status` URI). Language ID `sugit` scopes all keybindings.
- **Git backend**: Hybrid — `vscode.git` API for reading state + staging (`repository.add()`), git CLI for unstage (`git reset HEAD`), commits, and log. After CLI mutations, call `repository.status()` to force the API to re-sync.
- **Line map**: Each render produces a `LineMap` mapping line numbers → file/section metadata. Commands read the cursor position, look up the line map, and act on the result.
- **Auto-refresh**: Subscribes to `repository.state.onDidChange`, debounced at 300ms.

## Conventions

- Commits: `type(context): description`, `fix(context):`, `chore(context):`, `refactor(context):` — one logical change per commit, single line message only. Context is optional if change is considered "root".
- Keybindings are all scoped to `editorTextFocus && editorLangId == 'sugit'`.
- Status layout order: header (root/branch/head) → recent commits → unstaged → untracked → staged → help line.
