import * as yaml from "js-yaml";
import { Node, Edge } from "reactflow";
import { OozieWorkflow, NodeData } from "../types";

export function flowToYaml(
  wf: OozieWorkflow,
  nodes: Node<NodeData>[],
  edges: Edge[]
): string {
  const idToName: Record<string, string> = {};
  nodes.forEach((n) => { idToName[n.id] = n.data.name; });

  const okMap: Record<string, string> = {};
  const errorMap: Record<string, string> = {};
  const forkPathsMap: Record<string, string[]> = {};

  edges.forEach((e) => {
    const srcName = idToName[e.source];
    const tgtName = idToName[e.target];
    if (!srcName || !tgtName) return;

    if (e.sourceHandle === "ok") {
      const srcNode = nodes.find((n) => n.id === e.source);
      if (srcNode?.data.type === "fork") {
        if (!forkPathsMap[srcName]) forkPathsMap[srcName] = [];
        forkPathsMap[srcName].push(tgtName);
      } else {
        // If target is the combined end_kill node, resolve to "End" or kill name
        const tgtNode = nodes.find((n) => n.id === e.target);
        if (tgtNode?.data.type === "end_kill") {
          okMap[srcName] = e.targetHandle === "kill-input"
            ? (wf.workflow.kill.name ?? "Kill")
            : "End";
        } else {
          okMap[srcName] = tgtName;
        }
      }
    } else if (e.sourceHandle === "error") {
      errorMap[srcName] = tgtName;
    }
  });

  const killName = wf.workflow.kill.name ?? "Kill";

  const actions = nodes
    .filter((n) => !["start", "end", "kill", "end_kill"].includes(n.data.type))
    .map((n) => {
      const d = { ...n.data } as Record<string, unknown>;

      if (n.data.type === "fork") {
        d["paths"] = forkPathsMap[n.data.name] ?? (n.data as { paths: string[] }).paths;
      } else if (n.data.type === "join") {
        // join.to stays as-is
      } else if ("ok" in n.data) {
        if (okMap[n.data.name]) d["ok"] = okMap[n.data.name];
        if (errorMap[n.data.name]) d["error"] = errorMap[n.data.name];
      }

      // Remove undefined/null retry fields if they are defaults
      if (d["retryMax"] === 0 || d["retryMax"] === undefined) delete d["retryMax"];
      if (d["retryInterval"] === 10 || d["retryInterval"] === undefined) delete d["retryInterval"];
      if (d["retryPolicy"] === "periodic" || d["retryPolicy"] === undefined) delete d["retryPolicy"];

      // Remove undefined description
      if (!d["description"]) delete d["description"];

      // Rename camelCase retry keys to snake_case for YAML/Python
      if ("retryMax" in d) { d["retry_max"] = d["retryMax"]; delete d["retryMax"]; }
      if ("retryInterval" in d) { d["retry_interval"] = d["retryInterval"]; delete d["retryInterval"]; }
      if ("retryPolicy" in d) { d["retry_policy"] = d["retryPolicy"]; delete d["retryPolicy"]; }

      return d;
    });

  const out: Record<string, unknown> = { name: wf.name };
  if (wf.description) out["description"] = wf.description;
  if (wf.globalPropertiesPath) out["global_properties_path"] = wf.globalPropertiesPath;

  // Serialize git_config when enabled (camelCase → snake_case)
  if (wf.gitConfig?.enabled) {
    const gc = wf.gitConfig;
    const gcOut: Record<string, unknown> = {
      enabled: gc.enabled,
      repository: gc.repository,
      reference: gc.reference,
    };
    if (gc.useToken) {
      gcOut["use_token"] = true;
      gcOut["token"] = gc.token;
    }
    out["git_config"] = gcOut;
  }

  if (wf.schedule) {
    // Omit start — resolved at deploy time
    const { start: _omit, ...schedWithoutStart } = wf.schedule as unknown as Record<string, unknown> & { start?: unknown };
    out["schedule"] = schedWithoutStart;
  }

  const cleanProps: Record<string, unknown> = {};
  Object.entries(wf.properties).forEach(([k, v]) => { cleanProps[k] = v; });
  out["properties"] = cleanProps;

  if (wf.env_vars && Object.keys(wf.env_vars).length > 0) {
    out["env_vars"] = wf.env_vars;
  }

  const cleanCreds: Record<string, unknown> = {};
  Object.entries(wf.credentials).forEach(([k, v]) => { cleanCreds[k] = v; });
  out["credentials"] = cleanCreds;

  // Kill config: serialize KillEmailConfig
  const killOut: Record<string, unknown> = { name: killName };
  if (wf.workflow.kill.email) {
    const em = wf.workflow.kill.email;
    const emailOut: Record<string, unknown> = {
      to: em.to,
      subject: em.subject,
    };
    if (em.cc && em.cc.length > 0) emailOut["cc"] = em.cc;
    if (em.bcc && em.bcc.length > 0) emailOut["bcc"] = em.bcc;
    if (em.customMessage) emailOut["custom_message"] = em.customMessage;
    killOut["email"] = emailOut;
  }

  out["workflow"] = {
    kill: killOut,
    actions,
  };
  if (wf.workflow.app_path) {
    (out["workflow"] as Record<string, unknown>)["app_path"] = wf.workflow.app_path;
  }

  return yaml.dump(out, {
    indent: 2,
    lineWidth: 120,
    noRefs: true,
    sortKeys: false,
  });
}
