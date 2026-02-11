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

    const fileUri = vscode.Uri.file(`${gitService.root}/${info.file.path}`);
    await vscode.commands.executeCommand('vscode.open', fileUri);
  });
}
