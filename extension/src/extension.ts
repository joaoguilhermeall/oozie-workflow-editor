import * as vscode from "vscode";
import { OozieEditorProvider } from "./OozieEditorProvider";
import { initLogger, logger } from "./logger";

export function activate(context: vscode.ExtensionContext): void {
  initLogger(context);
  logger.info("Oozie Workflow Editor activated");

  context.subscriptions.push(
    vscode.window.registerCustomEditorProvider(
      "oozieEditor.workflowEditor",
      new OozieEditorProvider(context),
      {
        webviewOptions: { retainContextWhenHidden: true },
        supportsMultipleEditorsPerDocument: false,
      }
    )
  );

  context.subscriptions.push(
    vscode.commands.registerCommand("oozieEditor.openAsText", () => {
      const active = vscode.window.activeTextEditor;
      if (active) {
        vscode.commands.executeCommand(
          "vscode.openWith",
          active.document.uri,
          "default"
        );
      }
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand("oozieEditor.openAsVisual", () => {
      const uri =
        vscode.window.activeTextEditor?.document.uri ??
        (vscode.window.tabGroups.activeTabGroup.activeTab?.input as { uri?: vscode.Uri })?.uri;
      if (uri) {
        vscode.commands.executeCommand("vscode.openWith", uri, "oozieEditor.workflowEditor");
      }
    })
  );
}

export function deactivate(): void {}
