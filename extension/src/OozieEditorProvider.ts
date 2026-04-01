import * as vscode from "vscode";
import * as path from "path";
import * as fs from "fs";
import { logger } from "./logger";

type WebviewMessage =
  | { type: "ready" }
  | { type: "save"; yaml: string }
  | { type: "openAsText" }
  | { type: "log"; level: "info" | "warn" | "error" | "debug"; args: unknown[] };

function parsePropertiesFile(text: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || trimmed.startsWith("!")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx < 1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const value = trimmed.slice(eqIdx + 1).trim();
    if (key) result[key] = value;
  }
  return result;
}

export class OozieEditorProvider implements vscode.CustomTextEditorProvider {
  private static readonly viewType = "oozieEditor.workflowEditor";

  constructor(private readonly context: vscode.ExtensionContext) {}

  public async resolveCustomTextEditor(
    document: vscode.TextDocument,
    webviewPanel: vscode.WebviewPanel,
    _token: vscode.CancellationToken
  ): Promise<void> {
    const webview = webviewPanel.webview;
    const docName = path.basename(document.uri.fsPath);

    logger.info(`Opening editor for: ${docName}`);

    webview.options = {
      enableScripts: true,
      localResourceRoots: [
        vscode.Uri.file(path.join(this.context.extensionPath, "webview", "dist")),
      ],
    };

    webview.html = this._buildHtml(webview);

    const readGlobalProps = (): { props: Record<string, string>; filePath?: string } => {
      const dir = path.dirname(document.uri.fsPath);
      const globalPropsPath = path.join(dir, "global.properties");
      if (fs.existsSync(globalPropsPath)) {
        try {
          const text = fs.readFileSync(globalPropsPath, "utf8");
          const props = parsePropertiesFile(text);
          logger.info(`Loaded ${Object.keys(props).length} props from global.properties`);
          return { props, filePath: "global.properties" };
        } catch (err) {
          logger.warn(`Failed to read global.properties:`, err);
        }
      }
      return { props: {} };
    };

    const sendContent = () => {
      logger.debug(`Sending YAML to webview [${docName}]`);
      const { props: globalProps, filePath: globalPropsFilePath } = readGlobalProps();
      webview.postMessage({ type: "load", yaml: document.getText(), globalProps, globalPropsFilePath });
    };

    // Webview → Extension host
    webview.onDidReceiveMessage(
      async (msg: WebviewMessage) => {
        switch (msg.type) {
          case "ready":
            logger.info(`Webview ready [${docName}]`);
            sendContent();
            break;

          case "save":
            try {
              logger.info(`Saving [${docName}]`);
              await this._applyEdit(document, msg.yaml);
              logger.info(`Saved [${docName}]`);
            } catch (err) {
              logger.error(`Save failed [${docName}]:`, err);
              vscode.window.showErrorMessage(`Oozie Editor: failed to save — ${err}`);
            }
            break;

          case "openAsText":
            logger.info(`Opening as text [${docName}]`);
            await vscode.commands.executeCommand("vscode.openWith", document.uri, "default");
            break;

          // Relay webview console logs into the Output channel
          case "log":
            switch (msg.level) {
              case "debug": logger.debug(`[webview]`, ...msg.args); break;
              case "warn":  logger.warn(`[webview]`, ...msg.args); break;
              case "error": logger.error(`[webview]`, ...msg.args); break;
              default:      logger.info(`[webview]`, ...msg.args); break;
            }
            break;
        }
      },
      undefined,
      this.context.subscriptions
    );

    // External text edits (user edits YAML directly and saves)
    const changeSubscription = vscode.workspace.onDidChangeTextDocument((e) => {
      if (e.document.uri.toString() === document.uri.toString()) {
        logger.debug(`External change detected [${docName}], reloading webview`);
        sendContent();
      }
    });

    // Dev mode: auto-reload webview when webpack rebuilds bundle.js
    let bundleWatcher: vscode.FileSystemWatcher | undefined;
    if (this.context.extensionMode === vscode.ExtensionMode.Development) {
      const distUri = vscode.Uri.file(
        path.join(this.context.extensionPath, "webview", "dist")
      );
      bundleWatcher = vscode.workspace.createFileSystemWatcher(
        new vscode.RelativePattern(distUri, "bundle.js")
      );
      bundleWatcher.onDidChange(() => {
        logger.debug("bundle.js changed — reloading webview");
        webview.html = this._buildHtml(webview);
      });
    }

    webviewPanel.onDidDispose(() => {
      logger.info(`Editor closed [${docName}]`);
      changeSubscription.dispose();
      bundleWatcher?.dispose();
    });
  }

  private async _applyEdit(document: vscode.TextDocument, newContent: string): Promise<void> {
    const edit = new vscode.WorkspaceEdit();
    edit.replace(document.uri, new vscode.Range(0, 0, document.lineCount, 0), newContent);
    await vscode.workspace.applyEdit(edit);
    await document.save();
  }

  private _buildHtml(webview: vscode.Webview): string {
    const distPath = path.join(this.context.extensionPath, "webview", "dist");
    const bundlePath = path.join(distPath, "bundle.js");

    if (!fs.existsSync(bundlePath)) {
      logger.warn("bundle.js not found — showing fallback page");
      return `<!DOCTYPE html><html><body style="color:#cdd6f4;background:#1e1e2e;font-family:sans-serif;padding:2rem">
        <h2>Oozie Workflow Editor</h2>
        <p>Webview bundle not found. Run <code>npm run build</code> inside <code>extension/webview/</code>.</p>
      </body></html>`;
    }

    const bundleUri = webview.asWebviewUri(vscode.Uri.file(bundlePath));
    const nonce = this._nonce();

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta http-equiv="Content-Security-Policy"
        content="default-src 'none';
                 script-src 'nonce-${nonce}' ${webview.cspSource};
                 style-src ${webview.cspSource} 'unsafe-inline';
                 img-src ${webview.cspSource} data:;
                 font-src ${webview.cspSource};" />
  <title>Oozie Workflow Editor</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body, #root { width: 100%; height: 100%; overflow: hidden; }
    body { background: #1e1e2e; color: #cdd6f4; }
  </style>
</head>
<body>
  <div id="root"></div>
  <script nonce="${nonce}" src="${bundleUri}"></script>
</body>
</html>`;
  }

  private _nonce(): string {
    let text = "";
    const possible = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
    for (let i = 0; i < 32; i++) {
      text += possible.charAt(Math.floor(Math.random() * possible.length));
    }
    return text;
  }
}
