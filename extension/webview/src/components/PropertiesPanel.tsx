import React, { useState } from "react";
import { useWorkflowStore } from "../store/workflowStore";
import {
  NodeData, ShellScriptData, HiveScriptData, EmailData,
  GitShellScriptData, ForkData, JoinData, DecisionData, ScheduleConfig,
  KillEmailConfig, GitConfig,
} from "../types";

// ─── Shared primitives ────────────────────────────────────────────────────────

const labelStyle: React.CSSProperties = {
  fontSize: 10, color: "#6c7086", marginBottom: 3, fontWeight: 600,
  textTransform: "uppercase", letterSpacing: 0.5,
};

const inputStyle: React.CSSProperties = {
  width: "100%", background: "#24273a", border: "1px solid #45475a",
  borderRadius: 5, color: "#cdd6f4", padding: "4px 8px", fontSize: 12,
  marginBottom: 10, boxSizing: "border-box",
};

const selectStyle: React.CSSProperties = {
  width: "100%", background: "#24273a", border: "1px solid #45475a",
  borderRadius: 5, color: "#cdd6f4", padding: "4px 8px", fontSize: 12,
  marginBottom: 10,
};

const lbl = (text: string) => <div style={labelStyle}>{text}</div>;

const inp = (value: string, onChange: (v: string) => void, placeholder = "") => (
  <input value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} style={inputStyle} />
);

const numInp = (value: number | undefined, onChange: (v: number) => void, placeholder = "0") => (
  <input type="number" value={value ?? ""} placeholder={placeholder}
    onChange={(e) => onChange(Number(e.target.value))} style={inputStyle} />
);

const txtarea = (value: string, onChange: (v: string) => void) => (
  <textarea value={value} onChange={(e) => onChange(e.target.value)} rows={3}
    style={{ ...inputStyle, resize: "vertical", marginBottom: 10 }} />
);

const chk = (checked: boolean, onChange: (v: boolean) => void, text: string) => (
  <label style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 10, cursor: "pointer" }}>
    <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    <span style={{ fontSize: 12, color: "#cdd6f4" }}>{text}</span>
  </label>
);

const secTitle = (text: string) => (
  <div style={{ fontWeight: 700, fontSize: 12, color: "#89b4fa", marginBottom: 8, borderBottom: "1px solid #313244", paddingBottom: 4 }}>
    {text}
  </div>
);

const divider = <div style={{ height: 1, background: "#313244", margin: "8px 0" }} />;

// ─── Date picker (datetime-local) ─────────────────────────────────────────────

const datePicker = (value: string | undefined, onChange: (v: string) => void, label: string) => (
  <>
    {lbl(label)}
    <input type="datetime-local" value={value ?? ""}
      onChange={(e) => onChange(e.target.value)}
      style={{ ...inputStyle, colorScheme: "dark" }}
    />
  </>
);

// ─── Action selector (OK / Error targets) ─────────────────────────────────────

function ActionSelect({ value, onChange, includeEnd, nodes, killName }: {
  value: string;
  onChange: (v: string) => void;
  includeEnd: boolean;
  nodes: { data: NodeData }[];
  killName: string;
}) {
  const options = nodes
    .filter((n) => !["start", "end", "kill", "end_kill"].includes(n.data.type))
    .map((n) => n.data.name);
  if (includeEnd) options.push("End");
  else options.push(killName);

  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} style={selectStyle}>
      {options.map((o) => <option key={o} value={o}>{o}</option>)}
    </select>
  );
}

// ─── Retry config ─────────────────────────────────────────────────────────────

function RetrySection({ retryMax, retryInterval, onChange }: {
  retryMax: number | undefined;
  retryInterval: number | undefined;
  onChange: (patch: { retryMax?: number; retryInterval?: number }) => void;
}) {
  return (
    <>
      {secTitle("Retry (Falha Transitória)")}
      {lbl("Max Retries (0 = desabilitado)")}
      {numInp(retryMax ?? 0, (v) => onChange({ retryMax: v }))}
      {(retryMax ?? 0) > 0 && (
        <>
          {lbl("Interval (min)")}
          {numInp(retryInterval ?? 10, (v) => onChange({ retryInterval: v }))}
          <div style={{ fontSize: 10, color: "#6c7086", marginTop: -6, marginBottom: 10 }}>
            Policy: periodic (fixa)
          </div>
        </>
      )}
    </>
  );
}

// ─── Inherited env vars popover ───────────────────────────────────────────────

function InheritedEnvVarsButton({ envVars }: { envVars: Record<string, string> }) {
  const [open, setOpen] = useState(false);
  const entries = Object.entries(envVars);
  if (entries.length === 0) return null;

  return (
    <div style={{ position: "relative", marginBottom: 10 }}>
      <button
        onClick={() => setOpen(!open)}
        title="Variáveis de ambiente herdadas das configurações globais (somente leitura)"
        style={{
          background: "#24273a", border: "1px solid #45475a", borderRadius: 5,
          color: "#6c7086", cursor: "pointer", padding: "4px 10px", fontSize: 11,
          display: "flex", alignItems: "center", gap: 6, width: "100%",
        }}
      >
        <span>🔒</span>
        <span>{entries.length} env vars herdadas</span>
        <span style={{ marginLeft: "auto" }}>{open ? "▲" : "▼"}</span>
      </button>
      {open && (
        <div style={{
          position: "absolute", zIndex: 100, top: "100%", left: 0, right: 0,
          background: "#1e1e2e", border: "1px solid #45475a", borderRadius: 5,
          padding: "8px", maxHeight: 180, overflowY: "auto", boxShadow: "0 4px 12px #00000088",
        }}>
          <div style={{ fontSize: 9, color: "#6c7086", marginBottom: 4, textTransform: "uppercase", letterSpacing: 0.5 }}>
            Herdadas das Environment Variables globais — somente leitura
          </div>
          {entries.map(([k, v]) => (
            <div key={k} style={{ display: "flex", gap: 8, fontSize: 11, marginBottom: 2 }}>
              <span style={{ color: "#89b4fa", fontFamily: "monospace", minWidth: 80, flexShrink: 0 }}>{k}</span>
              <span style={{ color: "#6c7086", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{v}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── StringList ───────────────────────────────────────────────────────────────

function StringList({ values, onChange, placeholder }: { values: string[]; onChange: (v: string[]) => void; placeholder?: string }) {
  const safe = values ?? [];
  return (
    <div style={{ marginBottom: 10 }}>
      {safe.map((v, i) => (
        <div key={i} style={{ display: "flex", gap: 4, marginBottom: 3 }}>
          <input value={v} placeholder={placeholder}
            onChange={(e) => { const n = [...safe]; n[i] = e.target.value; onChange(n); }}
            style={{ flex: 1, minWidth: 100, background: "#24273a", border: "1px solid #45475a", borderRadius: 4, color: "#cdd6f4", padding: "3px 6px", fontSize: 11 }} />
          <button onClick={() => onChange(safe.filter((_, j) => j !== i))}
            style={{ background: "#f38ba822", border: "none", borderRadius: 4, color: "#f38ba8", cursor: "pointer", padding: "0 6px", fontSize: 12 }}>✕</button>
        </div>
      ))}
      <button onClick={() => onChange([...safe, ""])}
        style={{ background: "#313244", border: "1px solid #45475a", borderRadius: 4, color: "#89b4fa", cursor: "pointer", padding: "3px 10px", fontSize: 11 }}>
        + Add
      </button>
    </div>
  );
}

// ─── KeyValueEditor ───────────────────────────────────────────────────────────

function KeyValueEditor({ values, onChange, addLabel = "+ Add" }: {
  values: Record<string, string>;
  onChange: (v: Record<string, string>) => void;
  addLabel?: string;
}) {
  const entries = Object.entries(values ?? {});
  return (
    <div style={{ marginBottom: 10 }}>
      {entries.map(([k, v], i) => (
        <div key={i} style={{ display: "flex", gap: 4, marginBottom: 3 }}>
          <input value={k}
            onChange={(e) => { const n = { ...values }; delete n[k]; n[e.target.value] = v; onChange(n); }}
            placeholder="KEY"
            style={{ minWidth: 100, width: "40%", background: "#24273a", border: "1px solid #45475a", borderRadius: 4, color: "#cdd6f4", padding: "3px 6px", fontSize: 11 }} />
          <input value={v}
            onChange={(e) => onChange({ ...values, [k]: e.target.value })}
            placeholder="value"
            style={{ flex: 1, minWidth: 100, background: "#24273a", border: "1px solid #45475a", borderRadius: 4, color: "#cdd6f4", padding: "3px 6px", fontSize: 11 }} />
          <button onClick={() => { const n = { ...values }; delete n[k]; onChange(n); }}
            style={{ background: "#f38ba822", border: "none", borderRadius: 4, color: "#f38ba8", cursor: "pointer", padding: "0 6px", fontSize: 12 }}>✕</button>
        </div>
      ))}
      <button onClick={() => onChange({ ...values, "": "" })}
        style={{ background: "#313244", border: "1px solid #45475a", borderRadius: 4, color: "#89b4fa", cursor: "pointer", padding: "3px 10px", fontSize: 11 }}>
        {addLabel}
      </button>
    </div>
  );
}

// ─── Common action header (name, description, ok, error) ─────────────────────

function ActionHeader({ id, data, u }: {
  id: string;
  data: { name: string; description?: string; ok: string; error: string };
  u: (patch: Partial<NodeData>) => void;
}) {
  const { nodes, killConfig } = useWorkflowStore((s) => ({ nodes: s.nodes, killConfig: s.killConfig }));
  return (
    <>
      {lbl("Nome da Action")}
      {inp(data.name, (v) => u({ name: v } as Partial<NodeData>), "action_name")}
      {lbl("Descrição (opcional)")}
      {inp(data.description ?? "", (v) => u({ description: v || undefined } as Partial<NodeData>), "descrição da action")}
      {lbl("On Success →")}
      <ActionSelect value={data.ok} onChange={(v) => u({ ok: v } as Partial<NodeData>)}
        includeEnd nodes={nodes} killName={killConfig.name} />
      {lbl("On Error →")}
      <ActionSelect value={data.error} onChange={(v) => u({ error: v } as Partial<NodeData>)}
        includeEnd={false} nodes={nodes} killName={killConfig.name} />
    </>
  );
}

// ─── Action-specific panels ──────────────────────────────────────────────────

function ShellPanel({ id, data }: { id: string; data: ShellScriptData }) {
  const { updateNodeData, globalEnvVars } = useWorkflowStore((s) => ({
    updateNodeData: s.updateNodeData, globalEnvVars: s.globalEnvVars,
  }));
  const u = (patch: Partial<ShellScriptData>) => updateNodeData(id, patch);
  return (
    <>
      {secTitle("Shell Script")}
      <ActionHeader id={id} data={data} u={u as (patch: Partial<NodeData>) => void} />
      {divider}
      {lbl("Script Path (HDFS)")}
      {inp(data.script, (v) => u({ script: v }), "/hdfs/path/to/script.sh")}
      {lbl("Parameters")}
      <StringList values={data.parameters} onChange={(v) => u({ parameters: v })} placeholder="KEY=${coord:nominalTime()}" />
      {lbl("Files")}
      <StringList values={data.files} onChange={(v) => u({ files: v })} placeholder="/hdfs/path/file.jar#alias" />
      {chk(data.capture_output, (v) => u({ capture_output: v }), "Capture Output")}
      {lbl("Env Vars (action-específicos)")}
      <KeyValueEditor values={data.env_vars} onChange={(v) => u({ env_vars: v })} />
      <InheritedEnvVarsButton envVars={globalEnvVars} />
      {divider}
      <RetrySection retryMax={data.retryMax} retryInterval={data.retryInterval}
        onChange={(p) => u(p as Partial<ShellScriptData>)} />
    </>
  );
}

function HivePanel({ id, data }: { id: string; data: HiveScriptData }) {
  const { updateNodeData, credentials, globalEnvVars } = useWorkflowStore((s) => ({
    updateNodeData: s.updateNodeData, credentials: s.credentials, globalEnvVars: s.globalEnvVars,
  }));
  const u = (patch: Partial<HiveScriptData>) => updateNodeData(id, patch);
  const credNames = Object.keys(credentials);

  const toggleCred = (cname: string) => {
    const current = data.credentials ?? [];
    const updated = current.includes(cname)
      ? current.filter((c) => c !== cname)
      : [...current, cname];
    u({ credentials: updated });
  };

  return (
    <>
      {secTitle("Hive Script")}
      <ActionHeader id={id} data={data} u={u as (patch: Partial<NodeData>) => void} />
      {divider}
      {lbl("Script Path (HDFS)")}
      {inp(data.script, (v) => u({ script: v }), "/hdfs/path/to/script.hql")}
      {lbl("Credentials")}
      <div style={{ marginBottom: 10 }}>
        {credNames.length === 0 && (
          <div style={{ fontSize: 11, color: "#6c7086", marginBottom: 6 }}>
            Nenhuma credencial configurada. Configure em Credentials no painel global.
          </div>
        )}
        {credNames.map((c) => (
          <label key={c} style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 4, cursor: "pointer" }}>
            <input type="checkbox"
              checked={(data.credentials ?? []).includes(c)}
              onChange={() => toggleCred(c)} />
            <span style={{ fontSize: 12, color: "#cdd6f4", fontFamily: "monospace" }}>{c}</span>
          </label>
        ))}
      </div>
      {lbl("Parameters")}
      <StringList values={data.parameters} onChange={(v) => u({ parameters: v })} placeholder="KEY=value" />
      {lbl("Files")}
      <StringList values={data.files} onChange={(v) => u({ files: v })} placeholder="/hdfs/path/script.hql#script.hql" />
      <InheritedEnvVarsButton envVars={globalEnvVars} />
      {divider}
      <RetrySection retryMax={data.retryMax} retryInterval={data.retryInterval}
        onChange={(p) => u(p as Partial<HiveScriptData>)} />
    </>
  );
}

function EmailPanel({ id, data }: { id: string; data: EmailData }) {
  const { updateNodeData } = useWorkflowStore((s) => ({ updateNodeData: s.updateNodeData }));
  const u = (patch: Partial<EmailData>) => updateNodeData(id, patch);
  return (
    <>
      {secTitle("Email")}
      <ActionHeader id={id} data={data} u={u as (patch: Partial<NodeData>) => void} />
      {divider}
      {lbl("To")}
      {inp(data.to, (v) => u({ to: v }), "team@example.com")}
      {lbl("CC (opcional)")}
      {inp(data.cc ?? "", (v) => u({ cc: v || undefined }), "manager@example.com")}
      {lbl("Subject")}
      {inp(data.subject, (v) => u({ subject: v }), "Workflow ${wf:name()} completed")}
      {lbl("Body")}
      {txtarea(data.body, (v) => u({ body: v }))}
      {lbl("Content Type")}
      {inp(data.content_type, (v) => u({ content_type: v }), "text/plain")}
      {divider}
      <RetrySection retryMax={data.retryMax} retryInterval={data.retryInterval}
        onChange={(p) => u(p as Partial<EmailData>)} />
    </>
  );
}

function GitShellPanel({ id, data }: { id: string; data: GitShellScriptData }) {
  const { updateNodeData, globalEnvVars } = useWorkflowStore((s) => ({
    updateNodeData: s.updateNodeData, globalEnvVars: s.globalEnvVars,
  }));
  const u = (patch: Partial<GitShellScriptData>) => updateNodeData(id, patch);
  return (
    <>
      {secTitle("Git Shell Script")}
      <ActionHeader id={id} data={data} u={u as (patch: Partial<NodeData>) => void} />
      {divider}
      {lbl("Script Path (relativo ao repo git)")}
      {inp(data.script, (v) => u({ script: v }), "scripts/extract.sh")}
      {lbl("Git Ref (branch / tag / commit)")}
      {inp(data.ref, (v) => u({ ref: v }), "HEAD")}
      {lbl("Parameters")}
      <StringList values={data.parameters} onChange={(v) => u({ parameters: v })} placeholder="KEY=${coord:nominalTime()}" />
      {lbl("Files")}
      <StringList values={data.files} onChange={(v) => u({ files: v })} placeholder="/hdfs/path/extra.jar" />
      {lbl("Resources")}
      <StringList values={data.resources} onChange={(v) => u({ resources: v })} placeholder="/hdfs/path/lib.jar" />
      {chk(data.capture_output, (v) => u({ capture_output: v }), "Capture Output")}
      {lbl("Env Vars (action-específicos)")}
      <KeyValueEditor values={data.env_vars} onChange={(v) => u({ env_vars: v })} />
      <InheritedEnvVarsButton envVars={globalEnvVars} />
      {divider}
      <RetrySection retryMax={data.retryMax} retryInterval={data.retryInterval}
        onChange={(p) => u(p as Partial<GitShellScriptData>)} />
    </>
  );
}

function ForkPanel({ id, data }: { id: string; data: ForkData }) {
  const updateNodeData = useWorkflowStore((s) => s.updateNodeData);
  const u = (patch: Partial<ForkData>) => updateNodeData(id, patch);
  const { nodes } = useWorkflowStore((s) => ({ nodes: s.nodes }));
  const actionNames = nodes.filter((n) => !["start", "end", "kill", "end_kill"].includes(n.data.type)).map((n) => n.data.name);
  const safe = data.paths ?? [];

  return (
    <>
      {secTitle("Fork")}
      {lbl("Nome")}
      {inp(data.name, (v) => u({ name: v }), "fork_name")}
      {lbl("Caminhos (selecione as actions)")}
      <div style={{ marginBottom: 10 }}>
        {actionNames.map((name) => (
          <label key={name} style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 4, cursor: "pointer" }}>
            <input type="checkbox"
              checked={safe.includes(name)}
              onChange={(e) => {
                const updated = e.target.checked ? [...safe, name] : safe.filter((p) => p !== name);
                u({ paths: updated });
              }} />
            <span style={{ fontSize: 12, color: "#cdd6f4" }}>{name}</span>
          </label>
        ))}
      </div>
    </>
  );
}

function JoinPanel({ id, data }: { id: string; data: JoinData }) {
  const { updateNodeData, nodes, killConfig } = useWorkflowStore((s) => ({
    updateNodeData: s.updateNodeData, nodes: s.nodes, killConfig: s.killConfig,
  }));
  const u = (patch: Partial<JoinData>) => updateNodeData(id, patch);
  return (
    <>
      {secTitle("Join")}
      {lbl("Nome")}
      {inp(data.name, (v) => u({ name: v }), "join_name")}
      {lbl("Continuar para")}
      <ActionSelect value={data.to} onChange={(v) => u({ to: v })}
        includeEnd nodes={nodes} killName={killConfig.name} />
    </>
  );
}

function DecisionPanel({ id, data }: { id: string; data: DecisionData }) {
  const { updateNodeData, nodes, killConfig } = useWorkflowStore((s) => ({
    updateNodeData: s.updateNodeData, nodes: s.nodes, killConfig: s.killConfig,
  }));
  const u = (patch: Partial<DecisionData>) => updateNodeData(id, patch);
  return (
    <>
      {secTitle("Decision")}
      {lbl("Nome")}
      {inp(data.name, (v) => u({ name: v }), "decision_name")}
      {lbl("Casos")}
      {(data.cases ?? []).map((c, i) => (
        <div key={i} style={{ background: "#24273a", borderRadius: 6, padding: 8, marginBottom: 6, border: "1px solid #313244" }}>
          {lbl(`Caso ${i + 1} — Condição`)}
          {inp(c.condition, (v) => {
            const cases = [...(data.cases ?? [])];
            cases[i] = { ...cases[i], condition: v };
            u({ cases });
          }, "${someVar == 'yes'}")}
          {lbl("Ir para")}
          <ActionSelect value={c.to} onChange={(v) => {
            const cases = [...(data.cases ?? [])];
            cases[i] = { ...cases[i], to: v };
            u({ cases });
          }} includeEnd nodes={nodes} killName={killConfig.name} />
          <button onClick={() => u({ cases: (data.cases ?? []).filter((_, j) => j !== i) })}
            style={{ background: "#f38ba822", border: "none", borderRadius: 4, color: "#f38ba8", cursor: "pointer", padding: "2px 8px", fontSize: 11 }}>
            Remover caso
          </button>
        </div>
      ))}
      <button onClick={() => u({ cases: [...(data.cases ?? []), { condition: "", to: "" }] })}
        style={{ background: "#313244", border: "1px solid #45475a", borderRadius: 4, color: "#89b4fa", cursor: "pointer", padding: "3px 10px", fontSize: 11, marginBottom: 10 }}>
        + Add Caso
      </button>
      {lbl("Default (fallback)")}
      <ActionSelect value={data.default} onChange={(v) => u({ default: v })}
        includeEnd nodes={nodes} killName={killConfig.name} />
    </>
  );
}

// ─── EndKill panel ────────────────────────────────────────────────────────────

function EndKillPanel() {
  const { killConfig, setKillConfig } = useWorkflowStore((s) => ({
    killConfig: s.killConfig, setKillConfig: s.setKillConfig,
  }));
  const email = killConfig.email ?? { to: [], subject: "" };

  const setEmail = (patch: Partial<KillEmailConfig>) =>
    setKillConfig({ ...killConfig, email: { ...email, ...patch } });

  return (
    <>
      {secTitle("Kill — Notificação de Erro")}
      <div style={{ fontSize: 11, color: "#6c7086", marginBottom: 10 }}>
        Configurar o e-mail enviado quando o workflow falha e vai para o Kill.
      </div>
      {lbl("Destinatários (TO)")}
      <StringList values={email.to ?? []} onChange={(v) => setEmail({ to: v })} placeholder="ops@example.com" />
      {lbl("CC")}
      <StringList values={email.cc ?? []} onChange={(v) => setEmail({ cc: v })} placeholder="manager@example.com" />
      {lbl("BCC")}
      <StringList values={email.bcc ?? []} onChange={(v) => setEmail({ bcc: v })} placeholder="audit@example.com" />
      {lbl("Assunto")}
      {inp(email.subject ?? "", (v) => setEmail({ subject: v }), "[ERRO] Workflow ${wf:name()} falhou")}
      {lbl("Mensagem customizada (acrescida ao corpo padrão)")}
      {txtarea(email.customMessage ?? "", (v) => setEmail({ customMessage: v || undefined }))}
      <div style={{ fontSize: 10, color: "#6c7086", marginTop: -6, marginBottom: 10 }}>
        Corpo padrão incluído: "Workflow $&#123;wf:name()&#125; falhou. Nó de erro: $&#123;wf:lastErrorNode()&#125;. Mensagem: $&#123;wf:errorMessage(...)&#125;"
      </div>
      {divider}
      {secTitle("Nome do Nó Kill")}
      {lbl("Nome")}
      {inp(killConfig.name, (v) => setKillConfig({ ...killConfig, name: v }), "Kill")}
    </>
  );
}

// ─── Global props popover ─────────────────────────────────────────────────────

function GlobalPropsPopover({ loadedProperties, workflowProperties }: {
  loadedProperties: Record<string, string>;
  workflowProperties: Record<string, string>;
}) {
  const [open, setOpen] = useState(false);
  const overridden = new Set(Object.keys(loadedProperties).filter((k) => k in workflowProperties));
  const count = Object.keys(loadedProperties).length;

  return (
    <div style={{ position: "relative", marginBottom: 8 }}>
      <button
        onClick={() => setOpen(!open)}
        title="Ver propriedades carregadas do arquivo externo"
        style={{
          background: "none", border: "none", cursor: "pointer",
          color: "#a6e3a1", fontSize: 10, padding: 0, display: "flex", alignItems: "center", gap: 4,
        }}
      >
        ✓ {count} propriedade{count !== 1 ? "s" : ""} do arquivo global {open ? "▲" : "▼"}
        {overridden.size > 0 && (
          <span style={{ color: "#f9e2af", marginLeft: 4 }}
            title={`${overridden.size} sobrescritas pelo workflow`}>
            ⚠ {overridden.size} override{overridden.size !== 1 ? "s" : ""}
          </span>
        )}
      </button>
      {open && (
        <div style={{
          position: "absolute", top: "100%", left: 0, zIndex: 200,
          background: "#1e1e2e", border: "1px solid #313244", borderRadius: 6,
          padding: "8px 10px", maxHeight: 240, overflowY: "auto", minWidth: 280,
          boxShadow: "0 4px 16px #00000066",
        }}>
          <div style={{ fontSize: 9, color: "#6c7086", marginBottom: 6, textTransform: "uppercase", letterSpacing: 0.5 }}>
            Somente leitura — vêm de {"{global.properties}"}
          </div>
          {Object.entries(loadedProperties).map(([k, v]) => {
            const isOverridden = overridden.has(k);
            return (
              <div key={k} style={{ fontSize: 10, marginBottom: 3 }}
                title={isOverridden ? `Sobrescrido pelo workflow com: ${workflowProperties[k]}` : undefined}>
                <span style={{ color: isOverridden ? "#f9e2af" : "#89b4fa", fontFamily: "monospace" }}>{k}</span>
                <span style={{ color: "#6c7086" }}> = </span>
                {isOverridden
                  ? <>
                      <span style={{ textDecoration: "line-through", color: "#585b70" }}>{v}</span>
                      <span style={{ color: "#f9e2af", marginLeft: 6 }}>→ {workflowProperties[k]}</span>
                    </>
                  : <span style={{ color: "#a6adc8" }}>{v}</span>
                }
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── Git section ──────────────────────────────────────────────────────────────

function GitSection() {
  const { gitConfig, setGitConfig } = useWorkflowStore((s) => ({
    gitConfig: s.gitConfig,
    setGitConfig: s.setGitConfig,
  }));

  return (
    <>
      {secTitle("Configuração Git")}
      {chk(gitConfig.enabled, (v) => setGitConfig({ enabled: v }), "Workflow usa Git Actions")}
      {gitConfig.enabled && (
        <>
          {lbl("Repositório")}
          {inp(gitConfig.repository, (v) => setGitConfig({ repository: v }), "https://github.com/org/repo.git")}
          {lbl("Referência (branch / tag / commit)")}
          {inp(gitConfig.reference, (v) => setGitConfig({ reference: v }), "main")}
          {chk(gitConfig.useToken, (v) => setGitConfig({ useToken: v }), "Usar token de autenticação")}
          {gitConfig.useToken && (
            <>
              {lbl("Token")}
              <input type="password" value={gitConfig.token}
                onChange={(e) => setGitConfig({ token: e.target.value })}
                placeholder="${GIT_TOKEN}"
                style={inputStyle} />
            </>
          )}
          <div style={{ fontSize: 10, color: "#6c7086", marginBottom: 10 }}>
            GIT_REPOSITORY, GIT_REFERENCE e GIT_TOKEN serão injetados como env vars nos git_shell_script actions e em job.properties.
          </div>
        </>
      )}
    </>
  );
}

// ─── Global panel (nothing selected) ─────────────────────────────────────────

const CREDENTIAL_PRESETS: Record<string, { type: string; properties: Record<string, string> }> = {
  hcat: {
    type: "hcat",
    properties: {
      "hcat.metastore.uri": "",
      "hcat.metastore.principal": "",
    },
  },
  hive2: {
    type: "hive2",
    properties: {
      "hive2.jdbc.url": "",
      "hive2.server.principal": "",
    },
  },
  hbase: {
    type: "hbase",
    properties: {
      "hbase.zookeeper.quorum": "",
      "hbase.security.authentication": "kerberos",
    },
  },
};

function GlobalPanel() {
  const {
    name, description, setName, setDescription,
    schedule, setSchedule,
    properties, setProperty, removeProperty,
    globalEnvVars, setGlobalEnvVars,
    globalPropertiesPath, setGlobalPropertiesPath,
    loadedProperties,
    credentials, setCredential, removeCredential,
  } = useWorkflowStore();

  const [showCred, setShowCred] = useState<string | null>(null);
  const [newCredType, setNewCredType] = useState<string>("hcat");

  const sched: ScheduleConfig = schedule ?? {
    frequency: "", end: "", timezone: "UTC", status: "RUNNING", execution: "FIFO",
  };

  return (
    <>
      {secTitle("Job")}
      {lbl("Nome do Workflow")}
      {inp(name, setName, "wf_my_workflow")}
      {lbl("Descrição")}
      {inp(description, setDescription, "descrição opcional")}

      {divider}
      {secTitle("Schedule")}
      {chk(!!schedule, (v) => setSchedule(v ? sched : null), "Habilitar Schedule")}
      {schedule && (
        <>
          {lbl("Frequência (Cron)")}
          {inp(sched.frequency, (v) => setSchedule({ ...sched, frequency: v }), "0 1 * * *")}
          {datePicker(sched.end, (v) => setSchedule({ ...sched, end: v }), "Data de Fim")}
          {lbl("Timezone")}
          {inp(sched.timezone, (v) => setSchedule({ ...sched, timezone: v }), "America/Sao_Paulo")}
          {lbl("Status")}
          <select value={sched.status} onChange={(e) => setSchedule({ ...sched, status: e.target.value as "RUNNING" | "PAUSED" })} style={selectStyle}>
            <option value="RUNNING">RUNNING</option>
            <option value="PAUSED">PAUSED</option>
          </select>
          {lbl("Ordem de Execução")}
          <select value={sched.execution} onChange={(e) => setSchedule({ ...sched, execution: e.target.value as ScheduleConfig["execution"] })} style={selectStyle}>
            <option value="FIFO">FIFO</option>
            <option value="LIFO">LIFO</option>
            <option value="LAST_ONLY">LAST_ONLY</option>
            <option value="NONE">NONE</option>
          </select>
          <div style={{ fontSize: 10, color: "#6c7086", marginTop: -6, marginBottom: 10 }}>
            A data de início será resolvida automaticamente no deploy.
          </div>
        </>
      )}

      {divider}
      {secTitle("Properties (job.properties)")}
      <KeyValueEditor
        values={properties}
        onChange={(v) => {
          Object.keys(properties).forEach((k) => { if (!(k in v)) removeProperty(k); });
          Object.entries(v).forEach(([k, val]) => { if (k) setProperty(k, val); });
        }}
        addLabel="+ Add Property"
      />

      {divider}
      {secTitle("Environment Variables Globais")}
      <div style={{ fontSize: 10, color: "#6c7086", marginBottom: 6 }}>
        Injetadas como env vars em todas as Shell e Git Shell actions.
      </div>
      <KeyValueEditor
        values={globalEnvVars}
        onChange={setGlobalEnvVars}
        addLabel="+ Add Env Var"
      />

      {divider}
      {secTitle("Arquivo de Properties Global")}
      <div style={{ fontSize: 10, color: "#6c7086", marginBottom: 6 }}>
        Caminho relativo ao .oozie.yaml (ex: global.properties). Se existir, será carregado automaticamente.
      </div>
      {inp(globalPropertiesPath, setGlobalPropertiesPath, "global.properties")}
      {Object.keys(loadedProperties).length > 0 && (
        <GlobalPropsPopover loadedProperties={loadedProperties} workflowProperties={properties} />
      )}

      {divider}
      <GitSection />

      {divider}
      {secTitle("Credentials")}
      {Object.entries(credentials).map(([cname, cred]) => (
        <div key={cname} style={{ background: "#24273a", borderRadius: 6, padding: 8, marginBottom: 6, border: "1px solid #313244" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: "#cdd6f4" }}>{cname}</span>
            <div style={{ display: "flex", gap: 4 }}>
              <button onClick={() => setShowCred(showCred === cname ? null : cname)}
                style={{ background: "none", border: "none", color: "#89b4fa", cursor: "pointer", fontSize: 11 }}>
                {showCred === cname ? "▲" : "▼"}
              </button>
              <button onClick={() => removeCredential(cname)}
                style={{ background: "none", border: "none", color: "#f38ba8", cursor: "pointer", fontSize: 12 }}>✕</button>
            </div>
          </div>
          {showCred === cname && (
            <>
              {lbl("Tipo")}
              {inp(cred.type, (v) => setCredential(cname, { ...cred, type: v }), "hcat")}
              {lbl("Properties")}
              <KeyValueEditor
                values={cred.properties}
                onChange={(v) => setCredential(cname, { ...cred, properties: v })}
              />
            </>
          )}
        </div>
      ))}
      <div style={{ display: "flex", gap: 6, marginBottom: 10, alignItems: "center" }}>
        <select value={newCredType} onChange={(e) => setNewCredType(e.target.value)}
          style={{ ...selectStyle, marginBottom: 0, flex: 1 }}>
          <option value="hcat">hcat</option>
          <option value="hive2">hive2</option>
          <option value="hbase">hbase</option>
        </select>
        <button
          onClick={() => {
            const preset = CREDENTIAL_PRESETS[newCredType] ?? { type: newCredType, properties: {} };
            setCredential(newCredType, { type: preset.type, properties: { ...preset.properties } });
          }}
          style={{ background: "#313244", border: "1px solid #45475a", borderRadius: 4, color: "#89b4fa", cursor: "pointer", padding: "4px 10px", fontSize: 11, whiteSpace: "nowrap" }}>
          + Add
        </button>
      </div>
    </>
  );
}

// ─── Root PropertiesPanel ─────────────────────────────────────────────────────

export function PropertiesPanel({ width }: { width: number }) {
  const { selectedNodeId, nodes } = useWorkflowStore((s) => ({
    selectedNodeId: s.selectedNodeId,
    nodes: s.nodes,
  }));

  const selectedNode = selectedNodeId ? nodes.find((n) => n.id === selectedNodeId) : null;

  const renderPanel = () => {
    if (!selectedNode) return <GlobalPanel />;
    const data = selectedNode.data as NodeData;

    switch (data.type) {
      case "shell_script":    return <ShellPanel id={selectedNode.id} data={data as ShellScriptData} />;
      case "hive_script":     return <HivePanel id={selectedNode.id} data={data as HiveScriptData} />;
      case "email":           return <EmailPanel id={selectedNode.id} data={data as EmailData} />;
      case "git_shell_script":return <GitShellPanel id={selectedNode.id} data={data as GitShellScriptData} />;
      case "fork":            return <ForkPanel id={selectedNode.id} data={data as ForkData} />;
      case "join":            return <JoinPanel id={selectedNode.id} data={data as JoinData} />;
      case "decision":        return <DecisionPanel id={selectedNode.id} data={data as DecisionData} />;
      case "end_kill":        return <EndKillPanel />;
      case "start":
      case "end":
        return <div style={{ color: "#6c7086", fontSize: 12, marginTop: 12 }}>{data.name} é um nó de controle fixo.</div>;
      default:
        return <GlobalPanel />;
    }
  };

  return (
    <div
      style={{
        width,
        background: "#1e1e2e",
        borderLeft: "1px solid #313244",
        padding: "12px 10px",
        overflowY: "auto",
        flexShrink: 0,
        fontSize: 12,
      }}
    >
      {renderPanel()}
    </div>
  );
}
