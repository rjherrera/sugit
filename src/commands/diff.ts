import * as vscode from 'vscode';
import { GitService } from '../gitService';
import { SugitContentProvider } from '../contentProvider';
import { LineMap } from '../lineMap';
import { SCHEME } from '../constants';

function gitUri(relativePath: string, root: string, ref: string): vscode.Uri {
  const absolutePath = `${root}/${relativePath}`;
  return vscode.Uri.from({
    scheme: 'git',
    path: absolutePath,
    query: JSON.stringify({ path: absolutePath, ref }),
  });
}

export function createDiffCommands(
  gitService: GitService,
  getLineMap: () => LineMap | undefined,
  contentProvider: SugitContentProvider
): vscode.Disposable[] {
  const diffFile = vscode.commands.registerCommand('sugit.diffFile', async () => {
    const editor = vscode.window.activeTextEditor;
    if (!editor) { return; }
    const lineMap = getLineMap();
    if (!lineMap) { return; }

    const line = editor.selection.active.line;
    const info = lineMap.getLineInfo(line);
    if (!info?.file) { return; }

    const root = gitService.root;
    const filePath = info.file.path;

    if (info.type === 'unstaged' || info.type === 'untracked') {
      // Diff working tree vs index
      const left = gitUri(filePath, root, '~');
      const right = vscode.Uri.file(`${root}/${filePath}`);
      await vscode.commands.executeCommand('vscode.diff', left, right, `${filePath} (unstaged)`);
    } else if (info.type === 'staged') {
      // Diff index vs HEAD
      const left = gitUri(filePath, root, 'HEAD');
      const right = gitUri(filePath, root, '~');
      await vscode.commands.executeCommand('vscode.diff', left, right, `${filePath} (staged)`);
    }
  });

  const diffAll = vscode.commands.registerCommand('sugit.diffAll', async () => {
    try {
      const diff = await gitService.getDiff();
      if (!diff) {
        vscode.window.showInformationMessage('sugit: No unstaged changes');
        return;
      }
      const uri = vscode.Uri.parse(`${SCHEME}:diff`);
      contentProvider.updateContent(uri, diff);
      const doc = await vscode.workspace.openTextDocument(uri);
      await vscode.window.showTextDocument(doc, { preview: false });
      await vscode.languages.setTextDocumentLanguage(doc, 'diff');
    } catch (e: any) {
      vscode.window.showErrorMessage(`sugit: Failed to get diff: ${e.message}`);
    }
  });

  const diffAllCached = vscode.commands.registerCommand('sugit.diffAllCached', async () => {
    try {
      const diff = await gitService.getDiffCached();
      if (!diff) {
        vscode.window.showInformationMessage('sugit: No staged changes');
        return;
      }
      const uri = vscode.Uri.parse(`${SCHEME}:diff-cached`);
      contentProvider.updateContent(uri, diff);
      const doc = await vscode.workspace.openTextDocument(uri);
      await vscode.window.showTextDocument(doc, { preview: false });
      await vscode.languages.setTextDocumentLanguage(doc, 'diff');
    } catch (e: any) {
      vscode.window.showErrorMessage(`sugit: Failed to get staged diff: ${e.message}`);
    }
  });

  return [diffFile, diffAll, diffAllCached];
}
