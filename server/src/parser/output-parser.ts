import { EventEmitter } from 'events';
import { stripAnsi } from './ansi-strip';
import { STEP_PATTERN, CONFIRM_PATTERNS, THINKING_PATTERN, IDLE_PATTERNS } from './patterns';
import { extractChanges, extractSummary, FileChange } from './diff-extractor';

export type SessionState = 'idle' | 'running' | 'confirming' | 'done' | 'error';

export interface ParsedStep {
  action: string;
  detail: string;
  ts: number;
}

export interface ParsedConfirm {
  id: string;
  question: string;
  files: string[];
}

export interface ParsedResult {
  summary: string;
  files: FileChange[];
}

interface ParserEvents {
  state: (state: SessionState) => void;
  step: (step: ParsedStep) => void;
  confirm: (confirm: ParsedConfirm) => void;
  result: (result: ParsedResult) => void;
  error: (message: string) => void;
  raw: (data: string) => void;
}

export class OutputParser extends EventEmitter {
  private state: SessionState = 'idle';
  private lineBuffer = '';
  private rawBuffer = '';
  private idleTimer: NodeJS.Timeout | null = null;
  private confirmCounter = 0;
  private lastStepTime = 0;

  // Accumulated output for result extraction
  private outputAccumulator = '';

  constructor(private sessionId: string) {
    super();
  }

  get currentState(): SessionState {
    return this.state;
  }

  /**
   * Feed raw PTY output data into the parser
   */
  feed(data: string): void {
    // Always emit raw for the terminal viewer
    this.emit('raw', data);

    // Accumulate for result extraction
    this.outputAccumulator += data;
    if (this.outputAccumulator.length > 500_000) {
      this.outputAccumulator = this.outputAccumulator.slice(-500_000);
    }

    // Strip ANSI and process line by line
    const clean = stripAnsi(data);
    this.lineBuffer += clean;

    const lines = this.lineBuffer.split('\n');
    // Keep the last incomplete line in buffer
    this.lineBuffer = lines.pop() || '';

    for (const line of lines) {
      this.processLine(line.trim());
    }

    // Reset idle timer
    this.resetIdleTimer();
  }

  /**
   * Handle PTY process exit
   */
  onExit(exitCode: number): void {
    this.clearIdleTimer();

    if (exitCode !== 0) {
      this.setState('error');
      this.emit('error', `进程退出，代码: ${exitCode}`);
    } else {
      // Extract result from accumulated output
      const summary = extractSummary(stripAnsi(this.outputAccumulator));
      const files = extractChanges(this.outputAccumulator);
      this.setState('done');
      this.emit('result', { summary, files });
    }
  }

  /**
   * Reset parser state (e.g., when user sends a new message)
   */
  reset(): void {
    this.outputAccumulator = '';
    this.setState('running');
  }

  destroy(): void {
    this.clearIdleTimer();
    this.removeAllListeners();
  }

  private processLine(line: string): void {
    if (!line) return;

    // Check for tool use steps
    const stepMatch = line.match(STEP_PATTERN);
    if (stepMatch) {
      this.setState('running');
      const now = Date.now();
      this.lastStepTime = now;
      this.emit('step', {
        action: stepMatch[1].toLowerCase(),
        detail: stepMatch[2],
        ts: now,
      });
      return;
    }

    // Check for thinking
    if (THINKING_PATTERN.test(line)) {
      this.setState('running');
      this.emit('step', {
        action: 'think',
        detail: 'Thinking...',
        ts: Date.now(),
      });
      return;
    }

    // Check for confirmation prompts
    for (const pattern of CONFIRM_PATTERNS) {
      if (pattern.test(line)) {
        this.setState('confirming');
        this.confirmCounter++;
        // Try to extract file list from nearby lines
        const files = this.extractConfirmFiles();
        this.emit('confirm', {
          id: `confirm-${this.confirmCounter}`,
          question: line,
          files,
        });
        return;
      }
    }
  }

  private extractConfirmFiles(): string[] {
    // Look at recent output for file paths
    const recentOutput = stripAnsi(this.outputAccumulator.slice(-2000));
    const lines = recentOutput.split('\n');
    const files: string[] = [];
    const fileRe = /\s+([a-zA-Z0-9_\-./]+\.[a-zA-Z]+)/;

    for (const line of lines.slice(-10)) {
      const m = line.match(fileRe);
      if (m) files.push(m[1]);
    }
    return [...new Set(files)];
  }

  private setState(newState: SessionState): void {
    if (this.state !== newState) {
      this.state = newState;
      this.emit('state', newState);
    }
  }

  private resetIdleTimer(): void {
    this.clearIdleTimer();
    // If currently running, check for idle after 5 seconds of no output
    if (this.state === 'running') {
      this.idleTimer = setTimeout(() => {
        // Check if the last line looks like a prompt
        const lastContent = stripAnsi(this.lineBuffer);
        for (const pattern of IDLE_PATTERNS) {
          if (pattern.test(lastContent)) {
            this.setState('idle');
            return;
          }
        }
        // Even without prompt detection, 5s silence after running → probably idle
        this.setState('idle');
      }, 5000);
    }
  }

  private clearIdleTimer(): void {
    if (this.idleTimer) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
  }
}
