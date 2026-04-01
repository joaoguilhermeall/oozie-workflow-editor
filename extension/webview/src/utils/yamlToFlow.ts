import * as yaml from "js-yaml";
import { Node, Edge } from "reactflow";
import { OozieWorkflow, NodeData } from "../types";
import { applyDagreLayout } from "./autoLayout";

let _edgeId = 0;
const eid = () => `e_${++_edgeId}`;

let _nodeId = 0;
const nid = () => `n_${++_nodeId}`;

const END_KILL_ID = "end_kill_node";

function actionFlowType(type: NodeData["type"]): string {
  switch (type) {
    case "fork": return "forkNode";
    case "join": return "joinNode";
    case "decision": return "decisionNode";
    default: return "actionNode";
  }
}

function mkEdge(id: string, source: string, sourceHandle: string, target: string, targetHandle: string, color: string, extra: Partial<Edge> = {}): Edge {
  return {
    id, source, sourceHandle, target, targetHandle,
    type: "smoothstep",
    zIndex: 10,
    style: { stroke: color, ...(extra.style ?? {}) },
    ...extra,
  };
}

export function yamlToFlow(yamlText: string): {
  nodes: Node<NodeData>[];
  edges: Edge[];
  workflow: OozieWorkflow;
} {
  let wf: OozieWorkflow;
  try {
    wf = yaml.load(yamlText) as OozieWorkflow;
  } catch (err) {
    console.error("[yamlToFlow] YAML parse error:", err);
    wf = {
      name: "new_workflow",
      properties: {},
      credentials: {},
      workflow: { kill: { name: "Kill" }, actions: [] },
    };
  }

  if (!wf || typeof wf !== "object") {
    wf = {
      name: "new_workflow",
      properties: {},
      credentials: {},
      workflow: { kill: { name: "Kill" }, actions: [] },
    };
  }

  if (!wf.workflow) wf.workflow = { kill: { name: "Kill" }, actions: [] };
  if (!wf.workflow.kill) wf.workflow.kill = { name: "Kill" };
  if (!wf.workflow.actions) wf.workflow.actions = [];
  if (!wf.properties) wf.properties = {};
  if (!wf.credentials) wf.credentials = {};
  if (!wf.env_vars) wf.env_vars = {};

  const killName = wf.workflow.kill.name ?? "Kill";
  const nameToId: Record<string, string> = {};

  const nodes: Node<NodeData>[] = [];
  const edges: Edge[] = [];

  // --- fixed control nodes ---
  const startId = nid();
  nameToId["Start"] = startId;
  nameToId["End"] = END_KILL_ID;
  nameToId[killName] = END_KILL_ID;

  nodes.push({
    id: startId,
    type: "startNode",
    position: { x: 0, y: 0 },
    data: { type: "start", name: "Start" },
  });

  nodes.push({
    id: END_KILL_ID,
    type: "endKillNode",
    position: { x: 0, y: 0 },
    data: { type: "end_kill", name: "End" },
  });

  // --- action nodes ---
  const actions = wf.workflow.actions as NodeData[];
  actions.forEach((action) => {
    const id = nid();
    nameToId[action.name] = id;

    // Defensive: ensure arrays/objects are never undefined
    const safeAction = { ...action } as Record<string, unknown>;
    if ("parameters" in safeAction && !safeAction.parameters) safeAction.parameters = [];
    if ("files" in safeAction && !safeAction.files) safeAction.files = [];
    if ("resources" in safeAction && !safeAction.resources) safeAction.resources = [];
    if ("env_vars" in safeAction && !safeAction.env_vars) safeAction.env_vars = {};
    if ("credentials" in safeAction && !safeAction.credentials) safeAction.credentials = [];
    if ("paths" in safeAction && !safeAction.paths) safeAction.paths = [];
    if ("cases" in safeAction && !safeAction.cases) safeAction.cases = [];

    nodes.push({
      id,
      type: actionFlowType(action.type),
      position: { x: 0, y: 0 },
      data: safeAction as unknown as NodeData,
    });
  });

  // start → first action
  if (actions.length > 0) {
    const firstId = nameToId[actions[0].name];
    if (firstId) {
      edges.push(mkEdge(eid(), startId, "ok", firstId, "input", "#a6e3a1"));
    }
  }

  // --- edges from action transitions ---
  actions.forEach((action) => {
    const srcId = nameToId[action.name];
    if (!srcId) return;

    if ("ok" in action && action.ok) {
      const tgt = nameToId[action.ok] ?? END_KILL_ID;
      const tgtHandle = action.ok === killName ? "kill-input" : "input";
      edges.push(mkEdge(eid(), srcId, "ok", tgt, tgtHandle, "#a6e3a1"));
    }

    // Error edges: implicit when pointing to kill, explicit when pointing elsewhere
    if ("error" in action && action.error && action.error !== killName) {
      const tgt = nameToId[action.error];
      if (tgt) {
        edges.push(mkEdge(eid(), srcId, "error", tgt, "input", "#f38ba8", {
          style: { stroke: "#f38ba8", strokeDasharray: "5,5" },
        }));
      }
    }

    if (action.type === "fork") {
      (action.paths ?? []).forEach((p: string) => {
        const tgt = nameToId[p];
        if (tgt) {
          edges.push(mkEdge(eid(), srcId, "ok", tgt, "input", "#fab387"));
        }
      });
    }

    if (action.type === "join") {
      const tgt = nameToId[action.to] ?? END_KILL_ID;
      edges.push(mkEdge(eid(), srcId, "ok", tgt, "input", "#fab387"));
    }

    if (action.type === "decision") {
      (action.cases ?? []).forEach((c) => {
        const tgt = nameToId[c.to];
        if (tgt) {
          edges.push(mkEdge(eid(), srcId, "ok", tgt, "input", "#cba6f7", { label: c.condition }));
        }
      });
      const defTgt = nameToId[action.default];
      if (defTgt) {
        edges.push(mkEdge(eid(), srcId, "ok", defTgt, "input", "#cba6f7", {
          label: "default",
          style: { stroke: "#cba6f7", strokeDasharray: "4,4" },
        }));
      }
    }
  });

  const laid = applyDagreLayout(nodes, edges);
  return { nodes: laid, edges, workflow: wf };
}
