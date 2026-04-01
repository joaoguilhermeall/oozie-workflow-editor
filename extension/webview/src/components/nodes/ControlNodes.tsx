import React, { memo } from "react";
import { Handle, Position, NodeProps } from "reactflow";
import { NodeData } from "../../types";
import { useWorkflowStore } from "../../store/workflowStore";

// ─── Start Node ─────────────────────────────────────────────────────────────

export const StartNode = memo(({ selected }: NodeProps<NodeData>) => (
  <div
    style={{
      background: selected ? "#a6e3a1cc" : "#a6e3a1",
      border: `2px solid ${selected ? "#fff" : "#40a02b"}`,
      borderRadius: 20,
      padding: "6px 18px",
      fontSize: 12,
      fontWeight: 700,
      color: "#1e1e2e",
      userSelect: "none",
      whiteSpace: "nowrap",
    }}
  >
    ▶ Start
    <Handle
      type="source"
      id="ok"
      position={Position.Bottom}
      style={{ background: "#40a02b", width: 10, height: 10, bottom: -5 }}
    />
  </div>
));
StartNode.displayName = "StartNode";


// ─── Combined End + Kill Node ────────────────────────────────────────────────

export const EndKillNode = memo(({ id, selected }: NodeProps<NodeData>) => {
  const setSelected = useWorkflowStore((s) => s.setSelectedNode);

  return (
    <div
      onClick={() => setSelected(id)}
      style={{
        display: "flex",
        borderRadius: 10,
        border: `2px solid ${selected ? "#89b4fa" : "#45475a"}`,
        overflow: "hidden",
        cursor: "pointer",
        boxShadow: selected ? "0 0 0 2px #89b4fa44" : "none",
        userSelect: "none",
        minWidth: 200,
      }}
    >
      {/* End segment */}
      <div
        style={{
          flex: 1,
          background: selected ? "#89b4facc" : "#89b4fa",
          padding: "8px 14px",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          position: "relative",
          borderRight: "2px solid #1e1e2e",
        }}
      >
        <span style={{ fontSize: 11, fontWeight: 700, color: "#1e1e2e" }}>■ END</span>
        <Handle
          type="target"
          id="input"
          position={Position.Top}
          style={{ background: "#1e1e2e", width: 10, height: 10, top: -5, left: "30%" }}
        />
      </div>

      {/* Kill segment */}
      <div
        style={{
          flex: 1,
          background: selected ? "#f38ba8cc" : "#f38ba8",
          padding: "8px 14px",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          position: "relative",
        }}
      >
        <span style={{ fontSize: 11, fontWeight: 700, color: "#1e1e2e" }}>✕ KILL</span>
        <Handle
          type="target"
          id="kill-input"
          position={Position.Top}
          style={{ background: "#1e1e2e", width: 10, height: 10, top: -5, left: "70%" }}
        />
      </div>
    </div>
  );
});
EndKillNode.displayName = "EndKillNode";


// ─── Fork Node ──────────────────────────────────────────────────────────────

export const ForkNode = memo(({ id, data, selected }: NodeProps<NodeData>) => {
  const setSelected = useWorkflowStore((s) => s.setSelectedNode);
  return (
    <div
      onClick={() => setSelected(id)}
      style={{
        background: selected ? "#fab387cc" : "#fab387",
        border: `2px solid ${selected ? "#fff" : "#fe640b"}`,
        borderRadius: 6,
        padding: "6px 18px",
        clipPath: "polygon(10% 0%, 90% 0%, 100% 50%, 90% 100%, 10% 100%, 0% 50%)",
        fontSize: 11,
        fontWeight: 700,
        color: "#1e1e2e",
        textAlign: "center",
        cursor: "pointer",
        userSelect: "none",
        minWidth: 120,
      }}
    >
      <Handle type="target" id="input" position={Position.Top}
        style={{ background: "#1e1e2e", width: 8, height: 8, top: -4 }} />
      ⑂ {data.name}
      <Handle type="source" id="ok" position={Position.Bottom}
        style={{ background: "#1e1e2e", width: 8, height: 8, bottom: -4 }} />
    </div>
  );
});
ForkNode.displayName = "ForkNode";


// ─── Join Node ──────────────────────────────────────────────────────────────

export const JoinNode = memo(({ id, data, selected }: NodeProps<NodeData>) => {
  const setSelected = useWorkflowStore((s) => s.setSelectedNode);
  return (
    <div
      onClick={() => setSelected(id)}
      style={{
        background: selected ? "#fab387cc" : "#fab387",
        border: `2px solid ${selected ? "#fff" : "#fe640b"}`,
        borderRadius: 6,
        padding: "6px 18px",
        clipPath: "polygon(10% 0%, 90% 0%, 100% 50%, 90% 100%, 10% 100%, 0% 50%)",
        fontSize: 11,
        fontWeight: 700,
        color: "#1e1e2e",
        textAlign: "center",
        cursor: "pointer",
        userSelect: "none",
        minWidth: 120,
      }}
    >
      <Handle type="target" id="input" position={Position.Top}
        style={{ background: "#1e1e2e", width: 8, height: 8, top: -4 }} />
      ⑃ {data.name}
      <Handle type="source" id="ok" position={Position.Bottom}
        style={{ background: "#1e1e2e", width: 8, height: 8, bottom: -4 }} />
    </div>
  );
});
JoinNode.displayName = "JoinNode";


// ─── Decision Node ───────────────────────────────────────────────────────────

export const DecisionNode = memo(({ id, data, selected }: NodeProps<NodeData>) => {
  const setSelected = useWorkflowStore((s) => s.setSelectedNode);
  return (
    <div
      onClick={() => setSelected(id)}
      style={{
        background: selected ? "#cba6f7cc" : "#cba6f7",
        border: `2px solid ${selected ? "#fff" : "#8839ef"}`,
        borderRadius: 4,
        padding: "10px 24px",
        clipPath: "polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)",
        fontSize: 11,
        fontWeight: 700,
        color: "#1e1e2e",
        textAlign: "center",
        cursor: "pointer",
        userSelect: "none",
        minWidth: 140,
        minHeight: 60,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Handle type="target" id="input" position={Position.Top}
        style={{ background: "#1e1e2e", width: 8, height: 8, top: -4 }} />
      ◇ {data.name}
      <Handle type="source" id="ok" position={Position.Bottom}
        style={{ background: "#1e1e2e", width: 8, height: 8, bottom: -4 }} />
    </div>
  );
});
DecisionNode.displayName = "DecisionNode";
