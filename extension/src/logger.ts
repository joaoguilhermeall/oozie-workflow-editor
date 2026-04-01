import * as vscode from "vscode";

let _channel: vscode.LogOutputChannel | undefined;

export function initLogger(context: vscode.ExtensionContext): vscode.LogOutputChannel {
  _channel = vscode.window.createOutputChannel("Oozie Workflow Editor", { log: true });
  context.subscriptions.push(_channel);
  return _channel;
}

export const logger = {
  info:  (...args: unknown[]) => _channel?.info(format(args)),
  warn:  (...args: unknown[]) => _channel?.warn(format(args)),
  error: (...args: unknown[]) => _channel?.error(format(args)),
  debug: (...args: unknown[]) => _channel?.debug(format(args)),
  show:  () => _channel?.show(true),
};

function format(args: unknown[]): string {
  return args
    .map((a) => (typeof a === "object" ? JSON.stringify(a, null, 2) : String(a)))
    .join(" ");
}
