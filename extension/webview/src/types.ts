// Shared TypeScript types mirroring the Pydantic models

export type ScheduleStatus = "RUNNING" | "PAUSED";
export type ScheduleExecution = "FIFO" | "LIFO" | "LAST_ONLY" | "NONE";
export type RetryPolicy = "periodic";
export type ActionKind =
  | "shell_script"
  | "hive_script"
  | "email"
  | "git_shell_script"
  | "fork"
  | "join"
  | "decision"
  | "start"
  | "end"
  | "kill"
  | "end_kill";

export interface ScheduleConfig {
  frequency: string;
  start?: string;        // optional — resolved at deploy time
  end: string;
  timezone: string;
  status: ScheduleStatus;
  execution: ScheduleExecution;
}

export interface CredentialConfig {
  type: string;
  properties: Record<string, string>;
}

export interface KillEmailConfig {
  to: string[];
  cc?: string[];
  bcc?: string[];
  subject: string;
  customMessage?: string;
}

export interface KillConfig {
  name: string;
  email?: KillEmailConfig;
}

// --- Retry fields shared by executable actions ---
export interface RetryConfig {
  retryMax?: number;      // retry-max (default 0)
  retryInterval?: number; // retry-interval in minutes (default 10)
  retryPolicy?: RetryPolicy;
}

// --- Action data shapes stored in ReactFlow node.data ---

export interface ShellScriptData extends RetryConfig {
  type: "shell_script";
  name: string;
  description?: string;
  script: string;
  files: string[];
  parameters: string[];
  env_vars: Record<string, string>;
  capture_output: boolean;
  ok: string;
  error: string;
}

export interface HiveScriptData extends RetryConfig {
  type: "hive_script";
  name: string;
  description?: string;
  script: string;
  credentials: string[];
  job_xml?: string;
  parameters: string[];
  files: string[];
  ok: string;
  error: string;
}

export interface EmailData extends RetryConfig {
  type: "email";
  name: string;
  description?: string;
  to: string;
  cc?: string;
  subject: string;
  body: string;
  content_type: string;
  ok: string;
  error: string;
}

export interface GitShellScriptData extends RetryConfig {
  type: "git_shell_script";
  name: string;
  description?: string;
  script: string;
  ref: string;
  parameters: string[];
  files: string[];
  resources: string[];
  env_vars: Record<string, string>;
  capture_output: boolean;
  ok: string;
  error: string;
}

export interface ForkData {
  type: "fork";
  name: string;
  paths: string[];
}

export interface JoinData {
  type: "join";
  name: string;
  to: string;
}

export interface DecisionCase {
  condition: string;
  to: string;
}

export interface DecisionData {
  type: "decision";
  name: string;
  cases: DecisionCase[];
  default: string;
}

export interface ControlData {
  type: "start" | "end" | "kill" | "end_kill";
  name: string;
}

export type NodeData =
  | ShellScriptData
  | HiveScriptData
  | EmailData
  | GitShellScriptData
  | ForkData
  | JoinData
  | DecisionData
  | ControlData;

export interface GitConfig {
  enabled: boolean;
  repository: string;
  useToken: boolean;
  token: string;
  reference: string;
}

// --- Workflow model (top-level) ---

export interface OozieWorkflow {
  name: string;
  description?: string;
  globalPropertiesPath?: string;
  gitConfig?: GitConfig;
  schedule?: ScheduleConfig;
  properties: Record<string, string>;
  env_vars?: Record<string, string>;
  credentials: Record<string, CredentialConfig>;
  workflow: {
    app_path?: string;
    kill: KillConfig;
    actions: NodeData[];
  };
}
