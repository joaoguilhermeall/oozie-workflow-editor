# Oozie Workflow Editor

A Visual Studio Code extension that provides a graphical editor for Apache Oozie workflows defined in YAML (`.oozie.yaml`). Design, visualize, and deploy Oozie workflows without writing XML by hand.

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
![VS Code Engine](https://img.shields.io/badge/vscode-%5E1.85.0-blue)
![Node](https://img.shields.io/badge/node-%5E18.x-green)
![Python](https://img.shields.io/badge/python-%5E3.9-yellow)

---

## Features

- **Visual graph editor** — drag-and-drop workflow builder powered by ReactFlow
- **YAML-native format** — define workflows in clean YAML instead of verbose Oozie XML
- **Action types supported**: Shell, Hive/SQL, Email, Git-based scripts, Fork/Join, Decision
- **Scheduler support** — configure Oozie coordinator jobs (cron-like expressions)
- **YAML → XML conversion** — offline script to generate `workflow.xml`, `coordinator.xml`, and `job.properties`
- **Full deployment pipeline** — upload artifacts to HDFS and submit to Oozie via REST API
- **Kerberos authentication** — keytab-based secure deployment to production clusters

---

## Repository Structure

```
oozie-workflow-editor/
├── extension/              # VS Code extension (TypeScript + React)
│   ├── src/                # Extension host (3 files)
│   ├── webview/            # React webview UI (14 components)
│   └── package.json
├── validator/              # Pydantic v2 data models for YAML validation
│   ├── models.py
│   └── requirements.txt
├── scripts/                # Python deployment & conversion scripts
│   ├── convert.py          # YAML → XML offline conversion
│   ├── deploy.py           # Full cluster deployment pipeline
│   ├── generators/         # XML generation modules
│   └── requirements.txt
└── examples/               # Sample workflow files
```

---
## Prerequisites

- **Node.js** (18.x minimum, 24.x recommended) — required for extension and webview builds
- **npm** (9.x minimum) — bundled with Node.js
- **Python** (3.9 minimum, 3.12 recommended) — for validator and deployment scripts
- **VS Code** (1.85.0 or later) — to run the extension
- **vsce** (latest) — only needed to package the `.vsix` file

---

## Local Setup

### 1. Clone the repository

```bash
git clone https://github.com/joaoguilhermeall/oozie-workflow-editor.git
cd oozie-workflow-editor
```

### 2. Install Node.js dependencies

The `extension/` directory is the npm workspace root and manages both the extension host and the webview UI. A single install is enough.

```bash
cd extension
npm install
```

This creates one shared `node_modules/` inside `extension/` for all packages.

### 3. Set up the Python environment

```bash
# Create and activate a virtual environment
python3 -m venv .venv
source .venv/bin/activate        # Linux/macOS
# .venv\Scripts\activate         # Windows

# Install dependencies for the deployment scripts
pip install -r scripts/requirements.txt

# Install dependencies for the validator models
pip install -r validator/requirements.txt
```

---

## Development Workflow

### Run in VS Code (recommended)

The project ships with preconfigured VS Code tasks and a debug launch configuration.

1. Open the repository root in VS Code.
2. Press **F5** (or go to **Run → Start Debugging**).

This will:
- Trigger the `build-all-dev` task, which compiles both the extension host and the webview in development mode.
- Open a new **Extension Development Host** window where the editor is active.

> Any `.oozie.yaml` file opened in the Extension Development Host will render in the visual editor.

### Watch mode (hot reload)

For iterative development, a single command watches both the extension host and the webview simultaneously:

```bash
cd extension
npm run watch
```

After each webpack rebuild, reload the Extension Development Host window (`Ctrl+Shift+P → Developer: Reload Window`) to pick up the changes.

### Available VS Code tasks (`Ctrl+Shift+B`)

| Task | Description |
|------|-------------|
| `build-all-dev` | Build extension + webview in dev mode (default) |
| `watch-all` | Watch extension + webview in parallel |

---

## Building for Production

```bash
cd extension
npm run build
```

Output files:
- `extension/dist/extension.js` — compiled extension host
- `extension/webview/dist/bundle.js` — compiled React UI

---

## Packaging and Installing the Extension

### Package as `.vsix`

```bash
# Install vsce globally if you don't have it
npm install -g @vscode/vsce

cd extension
npm run build   # must build before packaging
vsce package
```

This creates `oozie-workflow-editor-<version>.vsix` in the `extension/` directory.

### Install in VS Code

**Option A — Command line:**
```bash
code --install-extension extension/oozie-workflow-editor-0.1.0.vsix
```

**Option B — VS Code UI:**
1. Open the **Extensions** view (`Ctrl+Shift+X`).
2. Click the `...` menu → **Install from VSIX…**
3. Select the generated `.vsix` file.

After installation, any file matching `*.oozie.yaml` or `*.oozie.yml` will automatically open in the visual editor.

---

## Python Scripts

### Convert YAML to Oozie XML (offline)

Generates `workflow.xml`, `coordinator.xml`, and `job.properties` locally without touching a cluster:

```bash
source .venv/bin/activate
python scripts/convert.py examples/data-lake-pipeline.oozie.yaml
```

### Deploy to an Oozie cluster

```bash
source .venv/bin/activate
python scripts/deploy.py examples/data-lake-pipeline.oozie.yaml [OPTIONS]
```

| Option | Description |
|--------|-------------|
| `--dryrun` | Validate and generate artifacts without uploading |
| `--skip-upload` | Skip HDFS upload, only submit to Oozie |
| `--update` | Update an existing coordinator job instead of creating a new one |

> **Note:** Deployment requires a reachable Oozie cluster, Hadoop CLI tools (`hadoop fs`), and a valid Kerberos keytab configured in your workflow's `properties` section.

---

## Example Workflow

See [examples/data-lake-pipeline.oozie.yaml](examples/data-lake-pipeline.oozie.yaml) for a complete example that models a 3-layer data lake pipeline (Staging → Bronze → Silver → Gold) with Git-based extraction, parallel Hive transformations, quality checks, and email notifications.

---

## Debugging

The extension relays all webview `console.log` / `console.error` messages to the VS Code Output channel.

To view them:
1. Open **View → Output** (`Ctrl+Shift+U`).
2. Select **Oozie Workflow Editor** from the dropdown.

---

## Tech Stack

| Layer | Technologies |
|-------|-------------|
| Extension host | TypeScript, VS Code API |
| Webview UI | React 18, ReactFlow 11, Zustand, Dagre, js-yaml |
| Build | Webpack 5, ts-loader |
| Validation models | Python, Pydantic v2 |
| Deployment | Python, PyYAML |

---

## Contributing

1. Fork the repository and create a feature branch.
2. Follow the **Development Workflow** section to set up your environment.
3. Make your changes — the webview source lives in [extension/webview/src/](extension/webview/src/) and the extension host in [extension/src/](extension/src/).
4. Open a pull request describing the change and why it's needed.
