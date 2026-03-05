// Server → Client events
export interface StateEvent {
  type: 'state';
  sessionId: string;
  state: 'idle' | 'running' | 'confirming' | 'done' | 'error';
}

export interface StepEvent {
  type: 'step';
  sessionId: string;
  action: string; // read, edit, write, bash, search, think, etc.
  detail: string;
  ts: number;
}

export interface ConfirmEvent {
  type: 'confirm';
  sessionId: string;
  id: string;
  question: string;
  files?: string[];
}

export interface ResultEvent {
  type: 'result';
  sessionId: string;
  summary: string;
  files: Array<{
    path: string;
    added: number;
    removed: number;
    preview: string[];
  }>;
}

export interface ErrorEvent {
  type: 'error';
  sessionId: string;
  message: string;
}

export interface RawEvent {
  type: 'raw';
  sessionId: string;
  data: string;
}

export interface NotifyEvent {
  type: 'notify';
  sessionId: string;
  message: string;
}

export interface StartedEvent {
  type: 'started';
  sessionId: string;
}

export interface AttachedEvent {
  type: 'attached';
  sessionId: string;
}

export interface ExitEvent {
  type: 'exit';
  sessionId: string;
}

export interface DetachedEvent {
  type: 'detached';
}

export type ServerEvent =
  | StateEvent | StepEvent | ConfirmEvent | ResultEvent
  | ErrorEvent | RawEvent | NotifyEvent
  | StartedEvent | AttachedEvent | ExitEvent | DetachedEvent;

// Client → Server messages
export interface StartMessage {
  type: 'start';
  projectId: string;
  resume?: boolean;
  cols?: number;
  rows?: number;
}

export interface AttachMessage {
  type: 'attach';
  sessionId: string;
  cols?: number;
  rows?: number;
}

export interface InputMessage {
  type: 'input';
  data: string;
}

export interface ResizeMessage {
  type: 'resize';
  cols: number;
  rows: number;
}

export type ClientMessage = StartMessage | AttachMessage | InputMessage | ResizeMessage;
