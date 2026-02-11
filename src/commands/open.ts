import * as vscode from 'vscode';
import { LineMap } from '../lineMap';
import { GitService } from '../gitService';

export function createOpenCommand(
  gitService: GitService,
  getLineMap: () => LineMap | undefined
): vscode.Disposable {
  return vscode.commands.registerCommand('sugit.openFile', async () => {
    const editor = vscode.window.activeTextEditor;
    if (!editor) { return; }
    const lineMap = getLineMap();
    if (!lineMap) { return; }

    const line = editor.selection.active.line;
    const info = lineMap.getLineInfo(line);
    if (!info?.file) { return; }

    const filePath = vscode.Uri.file(`${gitService.root}/${info.file.path}`);
    try {
      const doc = await vscode.workspace.openTextDocument(filePath);
      await vscode.window.showTextDocument(doc, {
        preview: false,
        viewColumn: vscode.ViewColumn.Active,
      });
    } catch (e: any) {
      vscode.window.showErrorMessage(`sugit: Cannot open ${info.file.path}: ${e.message}`);
    }
  });
}
