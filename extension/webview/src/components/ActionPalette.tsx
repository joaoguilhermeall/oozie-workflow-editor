import React from "react";
import { useWorkflowStore } from "../store/workflowStore";

interface PaletteItem {
  type: string;
  label: string;
  icon: string;
  color: string;
}

const ACTIONS: PaletteItem[] = [
  { type: "shell_script",     label: "Shell Script",     icon: "⬡", color: "#89b4fa" },
  { type: "hive_script",      label: "Hive Script",      icon: "⬡", color: "#f9e2af" },
  { type: "email",            label: "Email",             icon: "✉", color: "#cba6f7" },
  { type: "git_shell_script", label: "Git Shell Script", icon: "⎇", color: "#a6e3a1" },
];

const CONTROLS: PaletteItem[] = [
  { type: "fork",     label: "Fork",     icon: "⑂", color: "#fab387" },
  { type: "join",     label: "Join",     icon: "⑁", color: "#fab387" },
  { type: "decision", label: "Decision", icon: "◇", color: "#cba6f7" },
];

function DraggableItem({ item }: { item: PaletteItem }) {
  const onDragStart = (e: React.DragEvent) => {
    e.dataTransfer.setData("application/oozie-node-type", item.type);
    e.dataTransfer.effectAllowed = "move";
  };

  return (
    <div
      draggable
      onDragStart={onDragStart}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 8,
        padding: "7px 10px",
        borderRadius: 6,
        cursor: "grab",
        userSelect: "none",
        background: "#24273a",
        marginBottom: 4,
        border: "1px solid #313244",
        transition: "background 0.1s",
      }}
      onMouseEnter={(e) => { (e.currentTarget as HTMLDivElement).style.background = "#313244"; }}
      onMouseLeave={(e) => { (e.currentTarget as HTMLDivElement).style.background = "#24273a"; }}
    >
      <span style={{ fontSize: 16, color: item.color }}>{item.icon}</span>
      <span style={{ fontSize: 12, color: "#cdd6f4" }}>{item.label}</span>
    </div>
  );
}

function Section({ title, items }: { title: string; items: PaletteItem[] }) {
  return (
    <div style={{ marginBottom: 16 }}>
      <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: 1, color: "#6c7086", textTransform: "uppercase", marginBottom: 6, paddingLeft: 4 }}>
        {title}
      </div>
      {items.map((item) => (
        <DraggableItem key={item.type} item={item} />
      ))}
    </div>
  );
}

export function ActionPalette() {
  const { lockNodes, setLockNodes } = useWorkflowStore((s) => ({
    lockNodes: s.lockNodes,
    setLockNodes: s.setLockNodes,
  }));

  return (
    <div
      style={{
        width: 180,
        background: "#1e1e2e",
        borderRight: "1px solid #313244",
        padding: "12px 8px 0",
        overflowY: "auto",
        flexShrink: 0,
        display: "flex",
        flexDirection: "column",
      }}
    >
      <div style={{ flex: 1 }}>
        <Section title="Actions" items={ACTIONS} />
        <Section title="Control" items={CONTROLS} />
      </div>

      {/* Lock toggle at bottom */}
      <div
        onClick={() => setLockNodes(!lockNodes)}
        title={lockNodes ? "Clique para permitir arrastar nós" : "Clique para travar layout"}
        style={{
          cursor: "pointer",
          padding: "8px 10px",
          borderTop: "1px solid #313244",
          color: lockNodes ? "#6c7086" : "#a6e3a1",
          fontSize: 11,
          display: "flex",
          alignItems: "center",
          gap: 6,
          userSelect: "none",
          background: lockNodes ? "transparent" : "#a6e3a122",
          borderRadius: "0 0 0 0",
          transition: "color 0.15s, background 0.15s",
        }}
      >
        <span>{lockNodes ? "🔒" : "🔓"}</span>
        <span>{lockNodes ? "Layout fixo" : "Layout livre"}</span>
      </div>
    </div>
  );
}
