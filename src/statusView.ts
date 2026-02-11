import { RepoState, StatusLineInfo, FileEntry, CommitEntry } from './types';
import { LineMap } from './lineMap';

export interface RenderResult {
  text: string;
  lineMap: LineMap;
}

export function renderStatus(state: RepoState): RenderResult {
  const lines: string[] = [];
  const lineInfos: StatusLineInfo[] = [];

  function addLine(text: string, info: StatusLineInfo): void {
    lines.push(text);
    lineInfos.push(info);
  }

  function addBlank(): void {
    addLine('', { type: 'blank' });
  }

  // Header
  addLine(`  ROOT:    ${state.root}`, { type: 'header' });
  const branchStr = state.upstream
    ? `${state.branch} -> ${state.upstream}`
    : state.branch;
  addLine(`  BRANCH:  ${branchStr}`, { type: 'header' });
  if (state.head) {
    addLine(`  HEAD:    ${state.head.hash} ${state.head.message}`, {
      type: 'header',
    });
  }
  addBlank();

  // Recent commits
  addLine(`  RECENT COMMITS`, {
    type: 'commits',
    sectionHeaderLine: true,
  });
  for (const commit of state.recentCommits) {
    addLine(`    ${commit.hash} ${commit.message}`, {
      type: 'commits',
      commit,
    });
  }
  addBlank();

  // Unstaged changes
  addLine(`  UNSTAGED CHANGES (${state.unstaged.length})`, {
    type: 'unstaged',
    sectionHeaderLine: true,
  });
  for (const file of state.unstaged) {
    addLine(`    ${file.status}  ${formatFilePath(file)}`, {
      type: 'unstaged',
      file,
    });
  }
  addBlank();

  // Untracked files
  addLine(`  UNTRACKED FILES (${state.untracked.length})`, {
    type: 'untracked',
    sectionHeaderLine: true,
  });
  for (const file of state.untracked) {
    addLine(`    ${file.status}  ${formatFilePath(file)}`, {
      type: 'untracked',
      file,
    });
  }
  addBlank();

  // Staged changes
  addLine(`  STAGED CHANGES (${state.staged.length})`, {
    type: 'staged',
    sectionHeaderLine: true,
  });
  for (const file of state.staged) {
    addLine(`    ${file.status}  ${formatFilePath(file)}`, {
      type: 'staged',
      file,
    });
  }
  addBlank();

  // Help line
  addLine(
    `  [s]tage  [u]nstage  [S]tage all  [U]nstage all  [o]pen  [e] diff  [f] diff all  [F] diff cached  [c]ommit  [tab] next  [r]efresh`,
    { type: 'help' }
  );

  return {
    text: lines.join('\n'),
    lineMap: new LineMap(lineInfos),
  };
}

function formatFilePath(file: FileEntry): string {
  if (file.originalPath) {
    return `${file.originalPath} -> ${file.path}`;
  }
  return file.path;
}
