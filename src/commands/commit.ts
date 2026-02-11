import * as vscode from 'vscode';
import { GitService } from '../gitService';

export function createCommitCommand(
  gitService: GitService,
  refresh: () => Promise<void>
): vscode.Disposable {
  return vscode.commands.registerCommand('sugit.commit', async () => {
    const message = await vscode.window.showInputBox({
      prompt: 'Commit message',
      placeHolder: 'Enter commit message...',
    });

    if (!message) { return; }

    try {
      await gitService.commit(message);
      await refresh();
      vscode.window.showInformationMessage(`sugit: Committed: ${message}`);
    } catch (e: any) {
      vscode.window.showErrorMessage(`sugit: Commit failed: ${e.message}`);
    }
  });
}
