// ANSI escape sequence stripping
// Handles CSI, OSC, and common control sequences

const ANSI_RE = /[\u001b\u009b][[()#;?]*(?:[0-9]{1,4}(?:;[0-9]{0,4})*)?[0-9A-ORZcf-nqry=><~]/g;
const OSC_RE = /\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\)/g;
const CTRL_RE = /[\x00-\x08\x0b\x0c\x0e-\x1f]/g;

export function stripAnsi(text: string): string {
  return text
    .replace(OSC_RE, '')
    .replace(ANSI_RE, '')
    .replace(CTRL_RE, '');
}
