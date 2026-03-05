// Pattern matching rules for Claude CLI output parsing

export interface ParseRule {
  name: string;
  pattern: RegExp;
  type: 'step' | 'confirm' | 'result' | 'error' | 'state';
  extract: (match: RegExpMatchArray, context: string) => Record<string, any>;
}

// Claude CLI uses ⏺ (U+23FA) as action marker
// Common patterns:
//   ⏺ Read(path/to/file)
//   ⏺ Edit(path/to/file)
//   ⏺ Write(path/to/file)
//   ⏺ Bash(command here)
//   ⏺ Search(query)
//   ⏺ Glob(pattern)
//   ⏺ Grep(pattern)
//   ⏺ TodoWrite(...)

export const STEP_PATTERN = /⏺\s+(\w+)\((.+?)\)/;

// Confirmation patterns
export const CONFIRM_PATTERNS = [
  /Do you want to proceed\?/i,
  /Allow\s*\/\s*Deny/i,
  /\[Y\/n\]/i,
  /\[y\/N\]/i,
  /Press Enter to continue/i,
  /Do you want to allow/i,
  /Would you like to/i,
];

// Error patterns
export const ERROR_PATTERNS = [
  /Error:/i,
  /error\[/,
  /FAILED/,
  /panic:/,
  /fatal:/i,
  /Permission denied/i,
];

// Idle detection: prompt-like patterns indicating Claude is waiting for input
export const IDLE_PATTERNS = [
  />\s*$/,  // simple prompt
  /\$\s*$/, // shell prompt
  /claude>\s*$/i,
];

// File change summary patterns
export const FILE_CHANGE_PATTERN = /([+-])\s*(\d+)\s+(.+)/;

// Thinking indicator
export const THINKING_PATTERN = /⏺\s+Thinking\.\.\./i;

export const rules: ParseRule[] = [
  {
    name: 'tool-use',
    pattern: STEP_PATTERN,
    type: 'step',
    extract: (match) => ({
      action: match[1].toLowerCase(),
      detail: match[2],
    }),
  },
  {
    name: 'thinking',
    pattern: THINKING_PATTERN,
    type: 'step',
    extract: () => ({
      action: 'think',
      detail: 'Thinking...',
    }),
  },
];
