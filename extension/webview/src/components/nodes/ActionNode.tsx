import React, { memo } from "react";
import { Handle, Position, NodeProps } from "reactflow";
import { NodeData } from "../../types";
import { useWorkflowStore } from "../../store/workflowStore";

const TYPE_META: Record<string, { icon: string; label: string; badge: string }> = {
  shell_script:     { icon: "⬡", label: "Shell Script",     badge: "SHELL"  },
  hive_script:      { icon: "⬡", label: "Hive Script",      badge: "HIVE"   },
  email:            { icon: "✉", label: "Email",             badge: "EMAIL"  },
  git_shell_script: { icon: "⎇", label: "Git Shell Script", badge: "GIT"    },
};

const BADGE_COLORS: Record<string, string> = {
  SHELL: "#89b4fa",
  HIVE:  "#f9e2af",
  EMAIL: "#cba6f7",
  GIT:   "#a6e3a1",
};

function getSubtext(data: NodeData): string {
  if ("script" in data && data.script) {
    const parts = data.script.split("/");
    return parts[parts.length - 1] || data.script;
  }
  if ("to" in data && (data as { to?: string }).to) return `→ ${(data as { to: string }).to}`;
  return "";
}

export const ActionNode = memo(({ id, data, selected }: NodeProps<NodeData>) => {
  const setSelected = useWorkflowStore((s) => s.setSelectedNode);
  const meta = TYPE_META[data.type] ?? { icon: "◈", label: data.type, badge: "?" };
  const badgeColor = BADGE_COLORS[meta.badge] ?? "#585b70";
  const subtext = getSubtext(data);
  const description = (data as { description?: string }).description;

  return (
    <div
      onClick={() => setSelected(id)}
      style={{
        width: 220,
        minHeight: 80,
        background: selected ? "#45475a" : "#313244",
        border: `2px solid ${selected ? "#89b4fa" : "#585b70"}`,
        borderRadius: 10,
        padding: "8px 12px",
        cursor: "pointer",
        boxShadow: selected ? "0 0 0 2px #89b4fa44" : "none",
        userSelect: "none",
      }}
    >
      <Handle
        type="target"
        id="input"
        position={Position.Top}
        style={{ background: "#585b70", width: 10, height: 10, top: -5 }}
      />

      {/* header row */}
      <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 4 }}>
        <span style={{ fontSize: 16 }}>{meta.icon}</span>
        <span
          style={{
            fontSize: 9, fontWeight: 700, letterSpacing: 1,
            background: badgeColor, color: "#1e1e2e",
            borderRadius: 4, padding: "1px 5px",
          }}
        >
          {meta.badge}
        </span>
      </div>

      {/* action name */}
      <div style={{ fontWeight: 700, fontSize: 13, color: "#cdd6f4", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
        {data.name}
      </div>

      {/* description */}
      {description && (
        <div style={{ fontSize: 10, color: "#89b4fa", marginTop: 1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", fontStyle: "italic" }}>
          {description}
        </div>
      )}

      {/* subtext: script name */}
      {subtext && (
        <div style={{ fontSize: 10, color: "#6c7086", fontFamily: "monospace", marginTop: 2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
          {subtext}
        </div>
      )}

      {/* ok handle — bottom center */}
      <Handle
        type="source"
        id="ok"
        position={Position.Bottom}
        style={{ background: "#a6e3a1", width: 10, height: 10, bottom: -5, left: "50%", transform: "translateX(-50%)" }}
      />
      {/* error handle — right side */}
      <Handle
        type="source"
        id="error"
        position={Position.Right}
        style={{ background: "#f38ba8", width: 8, height: 8, right: -4, top: "50%", transform: "translateY(-50%)" }}
      />
    </div>
  );
});

ActionNode.displayName = "ActionNode";
