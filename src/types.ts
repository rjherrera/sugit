export type FileStatus = 'M' | 'A' | 'D' | 'R' | 'C' | 'U' | '?';

export type SectionType =
  | 'header'
  | 'unstaged'
  | 'untracked'
  | 'staged'
  | 'commits'
  | 'help'
  | 'blank';

export interface FileEntry {
  path: string;
  status: FileStatus;
  section: 'unstaged' | 'untracked' | 'staged';
  originalPath?: string; // for renames
}

export interface CommitEntry {
  hash: string;
  message: string;
}

export interface RepoState {
  root: string;
  branch: string;
  upstream: string | undefined;
  head: CommitEntry | undefined;
  unstaged: FileEntry[];
  untracked: FileEntry[];
  staged: FileEntry[];
  recentCommits: CommitEntry[];
}

export interface StatusLineInfo {
  type: SectionType;
  file?: FileEntry;
  commit?: CommitEntry;
  sectionHeaderLine?: boolean;
}
