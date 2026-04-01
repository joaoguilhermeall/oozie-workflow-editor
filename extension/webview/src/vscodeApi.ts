// Bridge to the VS Code webview API
declare function acquireVsCodeApi(): {
  postMessage(msg: unknown): void;
  getState(): unknown;
  setState(state: unknown): void;
};

// Acquire once and cache — calling it twice throws
const _vscode = acquireVsCodeApi();

export const vscodeApi = {
  postMessage: (msg: unknown) => _vscode.postMessage(msg),
};

// ── Console relay ──────────────────────────────────────────────────────────
// Forwards webview console.* calls to the extension host Output channel.
// The extension host receives { type: "log", level, args } and prints them.

type LogLevel = "info" | "warn" | "error" | "debug";

function relay(level: LogLevel, args: unknown[]) {
  _vscode.postMessage({ type: "log", level, args });
}

const _origConsole = {
  log:   console.log.bind(console),
  warn:  console.warn.bind(console),
  error: console.error.bind(console),
  debug: console.debug.bind(console),
};

console.log   = (...args) => { _origConsole.log(...args);   relay("info",  args); };
console.warn  = (...args) => { _origConsole.warn(...args);  relay("warn",  args); };
console.error = (...args) => { _origConsole.error(...args); relay("error", args); };
console.debug = (...args) => { _origConsole.debug(...args); relay("debug", args); };

// Unhandled errors and promise rejections
window.addEventListener("error", (e) => {
  relay("error", [`Unhandled error: ${e.message}`, `at ${e.filename}:${e.lineno}:${e.colno}`]);
});

window.addEventListener("unhandledrejection", (e) => {
  relay("error", [`Unhandled promise rejection: ${String(e.reason)}`]);
});
