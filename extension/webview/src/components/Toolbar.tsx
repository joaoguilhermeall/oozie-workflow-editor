import React, { useState } from "react";
import { useWorkflowStore } from "../store/workflowStore";
import { vscodeApi } from "../vscodeApi";
import { validateWorkflow } from "../utils/workflowValidator";

export function Toolbar() {
  const { name, isDirty, saveToYaml, nodes, edges, openAsYaml } = useWorkflowStore((s) => ({
    name: s.name,
    isDirty: s.isDirty,
    saveToYaml: s.saveToYaml,
    nodes: s.nodes,
    edges: s.edges,
    openAsYaml: s.openAsYaml,
  }));

  const [errors, setErrors] = useState<{ nodeId: string; nodeName: string; message: string }[]>([]);
  const [showErrors, setShowErrors] = useState(false);

  const handleSave = () => {
    const validationErrors = validateWorkflow(nodes, edges);
    if (validationErrors.length > 0) {
      setErrors(validationErrors);
      setShowErrors(true);
      return;
    }
    setErrors([]);
    setShowErrors(false);
    const yaml = saveToYaml();
    vscodeApi.postMessage({ type: "save", yaml });
  };

  return (
    <div style={{ position: "relative", flexShrink: 0 }}>
      <div
        style={{
          height: 44,
          background: "#181825",
          borderBottom: "1px solid #313244",
          display: "flex",
          alignItems: "center",
          gap: 12,
          padding: "0 16px",
        }}
      >
        <span style={{ fontSize: 18 }}>⬡</span>
        <span style={{ fontWeight: 700, fontSize: 13, color: "#89b4fa", letterSpacing: 0.5 }}>
          Oozie Workflow Editor
        </span>
        <span style={{ fontSize: 13, color: "#6c7086", marginLeft: 4 }}>/</span>
        <span style={{ fontSize: 13, color: "#cdd6f4", fontFamily: "monospace" }}>{name}</span>

        {isDirty && (
          <span
            style={{ width: 8, height: 8, borderRadius: "50%", background: "#f9e2af", flexShrink: 0 }}
            title="Unsaved changes"
          />
        )}

        {showErrors && errors.length > 0 && (
          <span
            style={{
              fontSize: 11,
              color: "#f38ba8",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: 4,
            }}
            onClick={() => setShowErrors(!showErrors)}
          >
            ⚠ {errors.length} validation error{errors.length > 1 ? "s" : ""}
          </span>
        )}

        <div style={{ flex: 1 }} />

        <button
          onClick={openAsYaml}
          title="Open as YAML in text editor"
          style={{
            background: "#313244",
            color: "#cdd6f4",
            border: "none",
            borderRadius: 6,
            padding: "5px 12px",
            fontWeight: 600,
            fontSize: 12,
            cursor: "pointer",
            fontFamily: "monospace",
          }}
        >
          {"</>"}  YAML
        </button>

        <button
          onClick={handleSave}
          style={{
            background: isDirty ? "#89b4fa" : "#313244",
            color: isDirty ? "#1e1e2e" : "#6c7086",
            border: "none",
            borderRadius: 6,
            padding: "5px 14px",
            fontWeight: 700,
            fontSize: 12,
            cursor: isDirty ? "pointer" : "default",
            transition: "background 0.15s",
          }}
        >
          Save
        </button>
      </div>

      {/* Validation error dropdown */}
      {showErrors && errors.length > 0 && (
        <div
          style={{
            position: "absolute",
            top: 44,
            right: 0,
            zIndex: 999,
            background: "#1e1e2e",
            border: "1px solid #f38ba8",
            borderRadius: "0 0 6px 6px",
            padding: "8px 12px",
            minWidth: 320,
            maxWidth: 480,
            boxShadow: "0 4px 16px #00000066",
          }}
        >
          <div style={{ fontSize: 11, fontWeight: 700, color: "#f38ba8", marginBottom: 6 }}>
            Validation Errors — fix before saving
          </div>
          {errors.map((err, i) => (
            <div key={i} style={{ fontSize: 11, color: "#cdd6f4", marginBottom: 4, display: "flex", gap: 8 }}>
              <span style={{ color: "#f38ba8", flexShrink: 0 }}>•</span>
              <span>
                <span style={{ fontWeight: 700 }}>{err.nodeName}</span>
                {" — "}
                {err.message}
              </span>
            </div>
          ))}
          <div
            style={{ marginTop: 8, fontSize: 10, color: "#6c7086", cursor: "pointer", textAlign: "right" }}
            onClick={() => setShowErrors(false)}
          >
            Dismiss
          </div>
        </div>
      )}
    </div>
  );
}
