import * as vscode from 'vscode';
import { SCHEME, STATUS_URI_PATH, LANGUAGE_ID, DEBOUNCE_MS } from './constants';
import { SugitContentProvider } from './contentProvider';
import { GitService } from './gitService';
import { renderStatus } from './statusView';
import { LineMap } from './lineMap';
import { createStageCommands } from './commands/stage';
import { createNavigationCommands } from './commands/navigation';
import { createOpenCommand } from './commands/open';
import { createDiffCommands } from './commands/diff';
import { createCommitCommand } from './commands/commit';

let currentLineMap: LineMap | undefined;
let statusUri: vscode.Uri;
let refreshTimer: ReturnType<typeof setTimeout> | undefined;

export async function activate(context: vscode.ExtensionContext): Promise<void> {
  const gitService = new GitService();
  const contentProvider = new SugitContentProvider();

  statusUri = vscode.Uri.parse(`${SCHEME}:${STATUS_URI_PATH}`);

  // Register content provider
  context.subscriptions.push(
    vscode.workspace.registerTextDocumentContentProvider(SCHEME, contentProvider)
  );

  // Helper to get current lineMap
  function getLineMap(): LineMap | undefined {
    return currentLineMap;
  }

  // Refresh: re-read git state, re-render, update virtual document, restore cursor
  async function refresh(preserveFilePath?: string): Promise<void> {
    try {
      const state = await gitService.getRepoState();
      const { text, lineMap } = renderStatus(state);
      currentLineMap = lineMap;
      contentProvider.updateContent(statusUri, text);

      // Restore cursor position
      const editor = vscode.window.activeTextEditor;
      if (editor && editor.document.uri.toString() === statusUri.toString()) {
        let targetLine: number | undefined;

        if (preserveFilePath) {
          // Try to find the same file in any section
          targetLine = lineMap.findLineForFile(preserveFilePath);
          // If file moved (e.g., staged), try to find next file near old position
          if (targetLine === undefined) {
            targetLine = lineMap.findNextFileInSection(editor.selection.active.line);
          }
        }

        if (targetLine !== undefined) {
          const pos = new vscode.Position(targetLine, 0);
          editor.selection = new vscode.Selection(pos, pos);
          editor.revealRange(
            new vscode.Range(pos, pos),
            vscode.TextEditorRevealType.InCenterIfOutsideViewport
          );
        }
      }
    } catch (e: any) {
      vscode.window.showErrorMessage(`sugit: Refresh failed: ${e.message}`);
    }
  }

  // Debounced auto-refresh
  function debouncedRefresh(): void {
    if (refreshTimer) {
      clearTimeout(refreshTimer);
    }
    refreshTimer = setTimeout(() => {
      refresh();
    }, DEBOUNCE_MS);
  }

  // Register commands
  const stageCommands = createStageCommands(gitService, getLineMap, refresh);
  const navCommands = createNavigationCommands(getLineMap);
  const openCommand = createOpenCommand(gitService, getLineMap);
  const diffCommands = createDiffCommands(gitService, getLineMap, contentProvider);
  const commitCommand = createCommitCommand(gitService, () => refresh());

  context.subscriptions.push(...stageCommands, ...navCommands, openCommand, ...diffCommands, commitCommand);

  // Refresh command
  context.subscriptions.push(
    vscode.commands.registerCommand('sugit.refresh', () => refresh())
  );

  // Status command — opens the buffer
  context.subscriptions.push(
    vscode.commands.registerCommand('sugit.status', async () => {
      const initialized = await gitService.initialize();
      if (!initialized) { return; }

      // Subscribe to git state changes for auto-refresh
      context.subscriptions.push(
        gitService.onDidChange(() => debouncedRefresh())
      );

      // Initial render
      await refresh();

      // Open the virtual document
      const doc = await vscode.workspace.openTextDocument(statusUri);
      await vscode.window.showTextDocument(doc, {
        preview: false,
        viewColumn: vscode.ViewColumn.Active,
      });

      // Set the language for keybinding scoping
      await vscode.languages.setTextDocumentLanguage(doc, LANGUAGE_ID);

      // Make the buffer read-only
      await vscode.commands.executeCommand('workbench.action.files.setActiveEditorReadonlyInSession');
    })
  );

  // Clean up
  context.subscriptions.push(gitService, contentProvider);
}

export function deactivate(): void {
  if (refreshTimer) {
    clearTimeout(refreshTimer);
  }
}
