import * as vscode from 'vscode';
import { LineMap } from '../lineMap';

export function createNavigationCommands(
  getLineMap: () => LineMap | undefined
): vscode.Disposable[] {
  function moveCursorToLine(editor: vscode.TextEditor, line: number): void {
    const position = new vscode.Position(line, 0);
    editor.selection = new vscode.Selection(position, position);
    editor.revealRange(new vscode.Range(position, position), vscode.TextEditorRevealType.InCenterIfOutsideViewport);
  }

  const nextSection = vscode.commands.registerCommand('sugit.nextSection', () => {
    const editor = vscode.window.activeTextEditor;
    if (!editor) { return; }
    const lineMap = getLineMap();
    if (!lineMap) { return; }

    const currentLine = editor.selection.active.line;
    const next = lineMap.getNextSectionLine(currentLine);
    if (next !== undefined) {
      moveCursorToLine(editor, next);
    }
  });

  const previousSection = vscode.commands.registerCommand('sugit.previousSection', () => {
    const editor = vscode.window.activeTextEditor;
    if (!editor) { return; }
    const lineMap = getLineMap();
    if (!lineMap) { return; }

    const currentLine = editor.selection.active.line;
    const prev = lineMap.getPreviousSectionLine(currentLine);
    if (prev !== undefined) {
      moveCursorToLine(editor, prev);
    }
  });

  const goToTop = vscode.commands.registerCommand('sugit.goToTop', () => {
    const editor = vscode.window.activeTextEditor;
    if (!editor) { return; }
    const lineMap = getLineMap();
    if (!lineMap) { return; }

    const first = lineMap.getFirstSectionLine();
    if (first !== undefined) {
      moveCursorToLine(editor, first);
    }
  });

  return [nextSection, previousSection, goToTop];
}
