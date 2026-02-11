import * as vscode from 'vscode';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { FileEntry, RepoState, CommitEntry, FileStatus } from './types';
import { RECENT_COMMITS_COUNT } from './constants';

const execFileAsync = promisify(execFile) as (
  file: string,
  args: string[],
  options: { cwd: string }
) => Promise<{ stdout: string; stderr: string }>;

interface GitExtensionAPI {
  getAPI(version: number): GitAPI;
}

interface GitAPI {
  repositories: Repository[];
  onDidOpenRepository: vscode.Event<Repository>;
}

interface Repository {
  rootUri: vscode.Uri;
  state: RepositoryState;
  add(paths: string[]): Promise<void>;
  status(): Promise<void>;
  // Note: no unstage method in vscode.git API
}

interface RepositoryState {
  HEAD: { name?: string; commit?: string; upstream?: { name?: string } } | undefined;
  workingTreeChanges: Change[];
  indexChanges: Change[];
  untrackedChanges?: Change[];
  onDidChange: vscode.Event<void>;
}

interface Change {
  uri: vscode.Uri;
  originalUri: vscode.Uri;
  status: number;
}

// vscode.git Status enum values
const enum GitStatusCode {
  INDEX_MODIFIED = 0,
  INDEX_ADDED = 1,
  INDEX_DELETED = 2,
  INDEX_RENAMED = 3,
  INDEX_COPIED = 4,
  MODIFIED = 5,
  DELETED = 6,
  UNTRACKED = 7,
  IGNORED = 8,
  INTENT_TO_ADD = 9,
  ADDED_BY_US = 10,
  ADDED_BY_THEM = 11,
  DELETED_BY_US = 12,
  DELETED_BY_THEM = 13,
  BOTH_ADDED = 14,
  BOTH_DELETED = 15,
  BOTH_MODIFIED = 16,
}

function mapGitStatus(status: number): FileStatus {
  switch (status) {
    case GitStatusCode.INDEX_MODIFIED:
    case GitStatusCode.MODIFIED:
    case GitStatusCode.BOTH_MODIFIED:
      return 'M';
    case GitStatusCode.INDEX_ADDED:
    case GitStatusCode.ADDED_BY_US:
    case GitStatusCode.ADDED_BY_THEM:
    case GitStatusCode.BOTH_ADDED:
    case GitStatusCode.INTENT_TO_ADD:
      return 'A';
    case GitStatusCode.INDEX_DELETED:
    case GitStatusCode.DELETED:
    case GitStatusCode.DELETED_BY_US:
    case GitStatusCode.DELETED_BY_THEM:
    case GitStatusCode.BOTH_DELETED:
      return 'D';
    case GitStatusCode.INDEX_RENAMED:
      return 'R';
    case GitStatusCode.INDEX_COPIED:
      return 'C';
    case GitStatusCode.UNTRACKED:
      return '?';
    default:
      return 'M';
  }
}

function relativePath(root: string, uri: vscode.Uri): string {
  const fullPath = uri.fsPath;
  if (fullPath.startsWith(root)) {
    const rel = fullPath.slice(root.length);
    return rel.startsWith('/') ? rel.slice(1) : rel;
  }
  return fullPath;
}

export class GitService {
  private gitApi: GitAPI | undefined;
  private repository: Repository | undefined;
  private _onDidChange = new vscode.EventEmitter<void>();
  readonly onDidChange = this._onDidChange.event;
  private stateChangeDisposable: vscode.Disposable | undefined;

  async initialize(): Promise<boolean> {
    const gitExtension = vscode.extensions.getExtension<GitExtensionAPI>('vscode.git');
    if (!gitExtension) {
      vscode.window.showErrorMessage('sugit: Git extension not found');
      return false;
    }

    if (!gitExtension.isActive) {
      await gitExtension.activate();
    }

    this.gitApi = gitExtension.exports.getAPI(1);

    if (this.gitApi.repositories.length > 0) {
      this.setRepository(this.gitApi.repositories[0]);
      return true;
    }

    // Wait for a repository to open
    return new Promise((resolve) => {
      const disposable = this.gitApi!.onDidOpenRepository((repo) => {
        disposable.dispose();
        this.setRepository(repo);
        resolve(true);
      });

      // Timeout after 5s
      setTimeout(() => {
        disposable.dispose();
        if (!this.repository) {
          vscode.window.showErrorMessage('sugit: No git repository found');
          resolve(false);
        }
      }, 5000);
    });
  }

  private setRepository(repo: Repository): void {
    this.repository = repo;
    this.stateChangeDisposable?.dispose();
    this.stateChangeDisposable = repo.state.onDidChange(() => {
      this._onDidChange.fire();
    });
  }

  get root(): string {
    return this.repository?.rootUri.fsPath ?? '';
  }

  async getRepoState(): Promise<RepoState> {
    if (!this.repository) {
      throw new Error('No repository initialized');
    }

    const repo = this.repository;
    const rootPath = repo.rootUri.fsPath;
    const state = repo.state;

    const branch = state.HEAD?.name ?? 'HEAD (detached)';
    const upstream = state.HEAD?.upstream?.name;
    const headCommit = state.HEAD?.commit;

    let head: CommitEntry | undefined;
    if (headCommit) {
      try {
        const { stdout } = await execFileAsync(
          'git',
          ['log', '-1', '--format=%h %s', headCommit],
          { cwd: rootPath }
        );
        const line = stdout.trim();
        const spaceIdx = line.indexOf(' ');
        head = {
          hash: line.slice(0, spaceIdx),
          message: line.slice(spaceIdx + 1),
        };
      } catch {
        head = { hash: headCommit.slice(0, 7), message: '' };
      }
    }

    // Split workingTreeChanges: untracked (status 7) go to untracked section,
    // everything else goes to unstaged
    const unstaged: FileEntry[] = [];
    const untrackedFromWorkingTree: FileEntry[] = [];
    for (const c of state.workingTreeChanges) {
      const entry: FileEntry = {
        path: relativePath(rootPath, c.uri),
        status: mapGitStatus(c.status),
        section: c.status === GitStatusCode.UNTRACKED ? 'untracked' : 'unstaged',
        originalPath:
          c.originalUri.fsPath !== c.uri.fsPath
            ? relativePath(rootPath, c.originalUri)
            : undefined,
      };
      if (c.status === GitStatusCode.UNTRACKED) {
        untrackedFromWorkingTree.push(entry);
      } else {
        unstaged.push(entry);
      }
    }

    const staged: FileEntry[] = state.indexChanges.map((c) => ({
      path: relativePath(rootPath, c.uri),
      status: mapGitStatus(c.status),
      section: 'staged' as const,
      originalPath:
        c.originalUri.fsPath !== c.uri.fsPath
          ? relativePath(rootPath, c.originalUri)
          : undefined,
    }));

    // Collect untracked from all sources: workingTreeChanges (status 7),
    // dedicated untrackedChanges array, or CLI fallback. Dedupe by path.
    const untrackedByPath = new Map<string, FileEntry>();
    for (const f of untrackedFromWorkingTree) {
      untrackedByPath.set(f.path, f);
    }
    if (state.untrackedChanges && state.untrackedChanges.length > 0) {
      for (const c of state.untrackedChanges) {
        const p = relativePath(rootPath, c.uri);
        if (!untrackedByPath.has(p)) {
          untrackedByPath.set(p, {
            path: p,
            status: '?',
            section: 'untracked',
          });
        }
      }
    }
    let untracked = Array.from(untrackedByPath.values());
    if (untracked.length === 0) {
      untracked = await this.getUntrackedFilesCli(rootPath);
    }

    const recentCommits = await this.getRecentCommits(rootPath);

    return {
      root: rootPath,
      branch,
      upstream,
      head,
      unstaged,
      untracked,
      staged,
      recentCommits,
    };
  }

  private async getUntrackedFilesCli(cwd: string): Promise<FileEntry[]> {
    try {
      const { stdout } = await execFileAsync(
        'git',
        ['status', '--porcelain', '-uall'],
        { cwd }
      );
      return stdout
        .split('\n')
        .filter((line) => line.startsWith('??'))
        .map((line) => ({
          path: line.slice(3).trim(),
          status: '?' as FileStatus,
          section: 'untracked' as const,
        }));
    } catch {
      return [];
    }
  }

  private async getRecentCommits(cwd: string): Promise<CommitEntry[]> {
    try {
      const { stdout } = await execFileAsync(
        'git',
        ['log', '--oneline', `-n`, `${RECENT_COMMITS_COUNT}`, '--format=%h %s'],
        { cwd }
      );
      return stdout
        .trim()
        .split('\n')
        .filter((l) => l.length > 0)
        .map((line) => {
          const spaceIdx = line.indexOf(' ');
          return {
            hash: line.slice(0, spaceIdx),
            message: line.slice(spaceIdx + 1),
          };
        });
    } catch {
      return [];
    }
  }

  async stageFile(filePath: string): Promise<void> {
    if (!this.repository) { return; }
    const uri = vscode.Uri.file(`${this.root}/${filePath}`);
    await this.repository.add([uri.fsPath]);
  }

  async unstageFile(filePath: string): Promise<void> {
    if (!this.repository) { return; }
    await execFileAsync('git', ['reset', 'HEAD', '--', filePath], {
      cwd: this.root,
    });
    // Force vscode.git to re-read state after CLI mutation
    await this.repository.status();
  }

  async stageAll(): Promise<void> {
    if (!this.repository) { return; }
    await execFileAsync('git', ['add', '-A'], { cwd: this.root });
    await this.repository.status();
  }

  async unstageAll(): Promise<void> {
    if (!this.repository) { return; }
    await execFileAsync('git', ['reset', 'HEAD'], { cwd: this.root });
    await this.repository.status();
  }

  async getDiff(): Promise<string> {
    const { stdout } = await execFileAsync('git', ['diff'], { cwd: this.root });
    return stdout;
  }

  async getDiffCached(): Promise<string> {
    const { stdout } = await execFileAsync('git', ['diff', '--cached'], { cwd: this.root });
    return stdout;
  }

  async commit(message: string): Promise<void> {
    if (!this.repository) { return; }
    await execFileAsync('git', ['commit', '-m', message], { cwd: this.root });
    await this.repository.status();
  }

  dispose(): void {
    this.stateChangeDisposable?.dispose();
    this._onDidChange.dispose();
  }
}
