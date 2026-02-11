import { StatusLineInfo, SectionType } from './types';

export class LineMap {
  private lines: StatusLineInfo[] = [];
  private sectionHeaderLines: number[] = [];

  constructor(lines: StatusLineInfo[]) {
    this.lines = lines;
    this.sectionHeaderLines = lines
      .map((info, idx) => (info.sectionHeaderLine ? idx : -1))
      .filter((idx) => idx >= 0);
  }

  getLineInfo(line: number): StatusLineInfo | undefined {
    return this.lines[line];
  }

  getNextSectionLine(currentLine: number): number | undefined {
    for (const headerLine of this.sectionHeaderLines) {
      if (headerLine > currentLine) {
        return headerLine;
      }
    }
    // Wrap to first section
    return this.sectionHeaderLines[0];
  }

  getPreviousSectionLine(currentLine: number): number | undefined {
    for (let i = this.sectionHeaderLines.length - 1; i >= 0; i--) {
      if (this.sectionHeaderLines[i] < currentLine) {
        return this.sectionHeaderLines[i];
      }
    }
    // Wrap to last section
    return this.sectionHeaderLines[this.sectionHeaderLines.length - 1];
  }

  getFirstSectionLine(): number | undefined {
    return this.sectionHeaderLines[0];
  }

  findLineForFile(filePath: string, section?: SectionType): number | undefined {
    for (let i = 0; i < this.lines.length; i++) {
      const info = this.lines[i];
      if (info.file?.path === filePath) {
        if (!section || info.type === section) {
          return i;
        }
      }
    }
    return undefined;
  }

  findNextFileInSection(line: number): number | undefined {
    const info = this.lines[line];
    if (!info) { return undefined; }
    const section = info.type;

    // Search forward for next file in same section
    for (let i = line + 1; i < this.lines.length; i++) {
      if (this.lines[i].type === section && this.lines[i].file) {
        return i;
      }
      if (this.lines[i].type !== section && this.lines[i].type !== 'blank') {
        break;
      }
    }

    // Search backward for previous file in same section
    for (let i = line - 1; i >= 0; i--) {
      if (this.lines[i].type === section && this.lines[i].file) {
        return i;
      }
      if (this.lines[i].type !== section && this.lines[i].type !== 'blank') {
        break;
      }
    }

    return undefined;
  }

  get length(): number {
    return this.lines.length;
  }
}
