import * as vscode from 'vscode';
import { GitService } from '../gitService';
import { LineMap } from '../lineMap';

export function createStageCommands(
  gitService: GitService,
  getLineMap: () => LineMap | undefined,
  refresh: (preserveFilePath?: string) => Promise<void>
): vscode.Disposable[] {
  const stage = vscode.commands.registerCommand('sugit.stage', async () => {
    const editor = vscode.window.activeTextEditor;
    if (!editor) { return; }
    const lineMap = getLineMap();
    if (!lineMap) { return; }

    const line = editor.selection.active.line;
    const info = lineMap.getLineInfo(line);
    if (!info?.file) { return; }
    if (info.type !== 'unstaged' && info.type !== 'untracked') { return; }

    const filePath = info.file.path;
    try {
      await gitService.stageFile(filePath);
      await refresh(filePath);
    } catch (e: any) {
      vscode.window.showErrorMessage(`sugit: Failed to stage ${filePath}: ${e.message}`);
    }
  });

  const unstage = vscode.commands.registerCommand('sugit.unstage', async () => {
    const editor = vscode.window.activeTextEditor;
    if (!editor) { return; }
    const lineMap = getLineMap();
    if (!lineMap) { return; }

    const line = editor.selection.active.line;
    const info = lineMap.getLineInfo(line);
    if (!info?.file) { return; }
    if (info.type !== 'staged') { return; }

    const filePath = info.file.path;
    try {
      await gitService.unstageFile(filePath);
      await refresh(filePath);
    } catch (e: any) {
      vscode.window.showErrorMessage(`sugit: Failed to unstage ${filePath}: ${e.message}`);
    }
  });

  const stageAll = vscode.commands.registerCommand('sugit.stageAll', async () => {
    try {
      await gitService.stageAll();
      await refresh();
    } catch (e: any) {
      vscode.window.showErrorMessage(`sugit: Failed to stage all: ${e.message}`);
    }
  });

  const unstageAll = vscode.commands.registerCommand('sugit.unstageAll', async () => {
    try {
      await gitService.unstageAll();
      await refresh();
    } catch (e: any) {
      vscode.window.showErrorMessage(`sugit: Failed to unstage all: ${e.message}`);
    }
  });

  return [stage, unstage, stageAll, unstageAll];
}
