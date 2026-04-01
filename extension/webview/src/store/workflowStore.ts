import { create } from "zustand";
import {
  Node,
  Edge,
  XYPosition,
  addEdge,
  Connection,
} from "reactflow";
import { OozieWorkflow, NodeData, KillConfig, ScheduleConfig, CredentialConfig, GitConfig } from "../types";
import { yamlToFlow } from "../utils/yamlToFlow";
import { flowToYaml } from "../utils/flowToYaml";
import { applyDagreLayout } from "../utils/autoLayout";
import { vscodeApi } from "../vscodeApi";

interface WorkflowStore {
  // workflow metadata
  name: string;
  description: string;
  schedule: ScheduleConfig | null;
  properties: Record<string, string>;
  globalEnvVars: Record<string, string>;
  globalPropertiesPath: string;
  loadedProperties: Record<string, string>;
  credentials: Record<string, CredentialConfig>;
  killConfig: KillConfig;
  gitConfig: GitConfig;

  // ui state
  lockNodes: boolean;

  // reactflow state
  nodes: Node<NodeData>[];
  edges: Edge[];
  selectedNodeId: string | null;
  isDirty: boolean;

  // actions
  loadFromYaml: (yaml: string, globalPropsFilePath?: string, globalProps?: Record<string, string>) => void;
  saveToYaml: () => string;
  openAsYaml: () => void;

  setName: (name: string) => void;
  setDescription: (desc: string) => void;
  setSchedule: (s: ScheduleConfig | null) => void;
  setProperty: (key: string, value: string) => void;
  removeProperty: (key: string) => void;
  setGlobalEnvVar: (key: string, value: string) => void;
  removeGlobalEnvVar: (key: string) => void;
  setGlobalEnvVars: (vars: Record<string, string>) => void;
  setGlobalPropertiesPath: (p: string) => void;
  setLoadedProperties: (props: Record<string, string>) => void;
  setCredential: (name: string, cred: CredentialConfig) => void;
  removeCredential: (name: string) => void;
  setKillConfig: (cfg: KillConfig) => void;
  setGitConfig: (patch: Partial<GitConfig>) => void;
  setLockNodes: (v: boolean) => void;

  setNodes: (nodes: Node<NodeData>[]) => void;
  updateNodesLayout: (nodes: Node<NodeData>[]) => void;
  setEdges: (edges: Edge[]) => void;
  onConnect: (connection: Connection) => void;

  addActionNode: (type: NodeData["type"], position: XYPosition) => void;
  updateNodeData: (id: string, data: Partial<NodeData>) => void;
  removeNode: (id: string) => void;
  setSelectedNode: (id: string | null) => void;
  markDirty: () => void;
}

let _nodeCounter = 0;
const uid = () => `node_${++_nodeCounter}_${Date.now()}`;

const DEFAULT_GIT_CONFIG: GitConfig = {
  enabled: false,
  repository: "",
  useToken: false,
  token: "",
  reference: "main",
};

function uniqueName(baseName: string, existingNames: Set<string>): string {
  if (!existingNames.has(baseName)) return baseName;
  let i = 2;
  while (existingNames.has(`${baseName}_${i}`)) i++;
  return `${baseName}_${i}`;
}

function defaultData(type: NodeData["type"], killName: string): NodeData {
  const base = { ok: "End", error: killName };
  const retry = { retryMax: 0, retryInterval: 10, retryPolicy: "periodic" as const };
  switch (type) {
    case "shell_script":
      return { type, name: "new_shell", script: "", files: [], parameters: [], env_vars: {}, capture_output: false, ...retry, ...base };
    case "hive_script":
      return { type, name: "new_hive", script: "", credentials: ["hcat", "hive2"], parameters: [], files: [], ...retry, ...base };
    case "email":
      return { type, name: "new_email", to: "", subject: "", body: "", content_type: "text/plain", ...retry, ...base };
    case "git_shell_script":
      return { type, name: "new_git_shell", script: "", ref: "HEAD", parameters: [], files: [], resources: [], env_vars: {}, capture_output: false, ...retry, ...base };
    case "fork":
      return { type, name: "new_fork", paths: [] };
    case "join":
      return { type, name: "new_join", to: "End" };
    case "decision":
      return { type, name: "new_decision", cases: [], default: "End" };
    case "start":
      return { type, name: "Start" };
    case "end":
    case "end_kill":
      return { type: "end_kill", name: "End" };
    case "kill":
      return { type, name: killName };
  }
}

function makeEdge(id: string, source: string, sourceHandle: string, target: string, targetHandle: string, color: string): Edge {
  return {
    id,
    source,
    sourceHandle,
    target,
    targetHandle,
    type: "smoothstep",
    zIndex: 10,
    style: { stroke: color },
  };
}

export const useWorkflowStore = create<WorkflowStore>((set, get) => ({
  name: "new_workflow",
  description: "",
  schedule: null,
  properties: {},
  globalEnvVars: {},
  globalPropertiesPath: "",
  loadedProperties: {},
  credentials: {},
  killConfig: { name: "Kill" },
  gitConfig: { ...DEFAULT_GIT_CONFIG },
  lockNodes: true,

  nodes: [],
  edges: [],
  selectedNodeId: null,
  isDirty: false,

  loadFromYaml: (yaml: string, globalPropsFilePath?: string, globalProps?: Record<string, string>) => {
    const { nodes, edges, workflow } = yamlToFlow(yaml);

    // Parse git_config from raw YAML object (snake_case → camelCase)
    const rawWf = workflow as OozieWorkflow & { git_config?: { enabled?: boolean; repository?: string; use_token?: boolean; token?: string; reference?: string } };
    const rawGit = rawWf.git_config;
    const gitConfig: GitConfig = rawGit ? {
      enabled: rawGit.enabled ?? false,
      repository: rawGit.repository ?? "",
      useToken: rawGit.use_token ?? false,
      token: rawGit.token ?? "",
      reference: rawGit.reference ?? "main",
    } : { ...DEFAULT_GIT_CONFIG };

    // Use globalPropsFilePath as default when YAML doesn't specify one
    const resolvedGlobalPath = workflow.globalPropertiesPath || globalPropsFilePath || "";

    set({
      name: workflow.name,
      description: workflow.description ?? "",
      schedule: workflow.schedule ?? null,
      properties: workflow.properties as Record<string, string>,
      globalEnvVars: (workflow.env_vars ?? {}) as Record<string, string>,
      globalPropertiesPath: resolvedGlobalPath,
      loadedProperties: globalProps ?? {},
      credentials: workflow.credentials,
      killConfig: workflow.workflow.kill,
      gitConfig,
      nodes,
      edges,
      isDirty: false,
    });
  },

  saveToYaml: (): string => {
    const s = get();
    const wf: OozieWorkflow = {
      name: s.name,
      description: s.description || undefined,
      globalPropertiesPath: s.globalPropertiesPath || undefined,
      gitConfig: s.gitConfig.enabled ? s.gitConfig : undefined,
      schedule: s.schedule ?? undefined,
      properties: s.properties,
      env_vars: Object.keys(s.globalEnvVars).length > 0 ? s.globalEnvVars : undefined,
      credentials: s.credentials,
      workflow: {
        kill: s.killConfig,
        actions: s.nodes
          .filter((n) => !["start", "end", "kill", "end_kill"].includes(n.data.type))
          .map((n) => n.data as NodeData),
      },
    };
    return flowToYaml(wf, s.nodes, s.edges);
  },

  openAsYaml: () => {
    vscodeApi.postMessage({ type: "openAsText" });
  },

  setName: (name) => set({ name, isDirty: true }),
  setDescription: (description) => set({ description, isDirty: true }),
  setSchedule: (schedule) => set({ schedule, isDirty: true }),

  setProperty: (key, value) =>
    set((s) => ({ properties: { ...s.properties, [key]: value }, isDirty: true })),
  removeProperty: (key) =>
    set((s) => {
      const p = { ...s.properties };
      delete p[key];
      return { properties: p, isDirty: true };
    }),

  setGlobalEnvVar: (key, value) =>
    set((s) => ({ globalEnvVars: { ...s.globalEnvVars, [key]: value }, isDirty: true })),
  removeGlobalEnvVar: (key) =>
    set((s) => {
      const v = { ...s.globalEnvVars };
      delete v[key];
      return { globalEnvVars: v, isDirty: true };
    }),
  setGlobalEnvVars: (vars) => set({ globalEnvVars: vars, isDirty: true }),
  setGlobalPropertiesPath: (globalPropertiesPath) => set({ globalPropertiesPath, isDirty: true }),
  setLoadedProperties: (loadedProperties) => set({ loadedProperties }),

  setCredential: (name, cred) =>
    set((s) => ({ credentials: { ...s.credentials, [name]: cred }, isDirty: true })),
  removeCredential: (name) =>
    set((s) => {
      const c = { ...s.credentials };
      delete c[name];
      return { credentials: c, isDirty: true };
    }),

  setKillConfig: (killConfig) => set({ killConfig, isDirty: true }),
  setGitConfig: (patch) =>
    set((s) => ({ gitConfig: { ...s.gitConfig, ...patch }, isDirty: true })),
  setLockNodes: (lockNodes) => set({ lockNodes }),

  setNodes: (nodes) => set({ nodes, isDirty: true }),
  updateNodesLayout: (nodes) => set({ nodes }),
  setEdges: (edges) => set({ edges, isDirty: true }),

  onConnect: (connection) =>
    set((s) => ({ edges: addEdge(connection, s.edges), isDirty: true })),

  addActionNode: (type, _position) => {
    const s = get();
    const killName = s.killConfig.name;
    const existingNames = new Set(s.nodes.map((n) => n.data.name));
    const data = defaultData(type, killName);
    // Ensure unique name
    (data as unknown as Record<string, unknown>).name = uniqueName(data.name as string, existingNames);
    const id = uid();

    const newNode: Node<NodeData> = {
      id,
      type: nodeTypeToReactFlowType(type),
      position: { x: 0, y: 0 },
      data,
    };

    const endKillNode = s.nodes.find((n) => n.data.type === "end_kill");
    const isActionType = !["fork", "join", "decision", "start", "end", "end_kill", "kill"].includes(type);

    let newEdges = [...s.edges];
    const newEdgesForNode: Edge[] = [];

    if (isActionType && endKillNode) {
      const prevOkEdge = newEdges.find(
        (e) => e.source !== id && e.sourceHandle === "ok" && e.target === endKillNode.id && e.targetHandle === "input"
      );
      if (prevOkEdge) {
        newEdges = newEdges.filter((e) => e.id !== prevOkEdge.id);
        newEdges.push({ ...prevOkEdge, id: uid(), target: id, targetHandle: "input", type: "smoothstep", zIndex: 10 });
      }
      newEdgesForNode.push(makeEdge(uid(), id, "ok", endKillNode.id, "input", "#a6e3a1"));
    }

    const allEdges = [...newEdges, ...newEdgesForNode];
    const allNodes = applyDagreLayout([...s.nodes, newNode], allEdges);

    set({ nodes: allNodes, edges: allEdges, isDirty: true });
  },

  updateNodeData: (id, patch) =>
    set((s) => ({
      nodes: s.nodes.map((n) =>
        n.id === id ? { ...n, data: { ...n.data, ...patch } as NodeData } : n
      ),
      isDirty: true,
    })),

  removeNode: (id) => {
    const s = get();

    const okEdgeOut = s.edges.find((e) => e.source === id && e.sourceHandle === "ok");
    const okEdgeIn = s.edges.find((e) => e.target === id && e.sourceHandle === "ok");
    const successor = okEdgeOut?.target;
    const predecessor = okEdgeIn?.source;

    let newEdges = s.edges.filter((e) => e.source !== id && e.target !== id);

    if (predecessor && successor) {
      newEdges.push(makeEdge(uid(), predecessor, "ok", successor, "input", "#a6e3a1"));
    }

    const remainingNodes = s.nodes.filter((n) => n.id !== id);
    const laidOut = applyDagreLayout(remainingNodes, newEdges);

    set({
      nodes: laidOut,
      edges: newEdges,
      selectedNodeId: s.selectedNodeId === id ? null : s.selectedNodeId,
      isDirty: true,
    });
  },

  setSelectedNode: (id) => set({ selectedNodeId: id }),
  markDirty: () => set({ isDirty: true }),
}));

function nodeTypeToReactFlowType(type: NodeData["type"]): string {
  switch (type) {
    case "start": return "startNode";
    case "end":
    case "end_kill": return "endKillNode";
    case "kill": return "endKillNode";
    case "fork": return "forkNode";
    case "join": return "joinNode";
    case "decision": return "decisionNode";
    default: return "actionNode";
  }
}
