// Extract file change information from Claude CLI output

export interface FileChange {
  path: string;
  added: number;
  removed: number;
  preview: string[];
}

// Patterns for detecting file changes in output
const DIFF_HEADER_RE = /^(?:---|\+\+\+)\s+[ab]\/(.+)/;
const DIFF_ADD_RE = /^\+(?!\+\+)/;
const DIFF_DEL_RE = /^-(?!--)/;

// Claude's summary format: "Modified N files: ..."
const SUMMARY_FILE_RE = /(?:Modified|Created|Deleted|Updated)\s+(\d+)\s+files?/i;

export function extractChanges(rawOutput: string): FileChange[] {
  const changes: FileChange[] = [];
  const lines = rawOutput.split('\n');
  let currentFile: FileChange | null = null;

  for (const line of lines) {
    const headerMatch = line.match(DIFF_HEADER_RE);
    if (headerMatch && line.startsWith('+++')) {
      if (currentFile) changes.push(currentFile);
      currentFile = {
        path: headerMatch[1],
        added: 0,
        removed: 0,
        preview: [],
      };
      continue;
    }

    if (currentFile) {
      if (DIFF_ADD_RE.test(line)) {
        currentFile.added++;
        if (currentFile.preview.length < 5) currentFile.preview.push(line);
      } else if (DIFF_DEL_RE.test(line)) {
        currentFile.removed++;
        if (currentFile.preview.length < 5) currentFile.preview.push(line);
      }
    }
  }

  if (currentFile) changes.push(currentFile);
  return changes;
}

export function extractSummary(rawOutput: string): string {
  // Look for summary-like lines in the output
  const lines = rawOutput.split('\n');
  for (let i = lines.length - 1; i >= Math.max(0, lines.length - 20); i--) {
    const line = lines[i].trim();
    if (SUMMARY_FILE_RE.test(line)) return line;
    if (line.includes('Successfully') || line.includes('完成') || line.includes('Done')) return line;
  }
  return '';
}
