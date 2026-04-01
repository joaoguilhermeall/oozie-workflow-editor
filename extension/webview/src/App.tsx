import React, { useCallback, useEffect, useRef, useState } from "react";
import ReactFlow, {
  Background,
  NodeTypes,
  useReactFlow,
  applyNodeChanges,
  applyEdgeChanges,
  EdgeChange,
} from "reactflow";
import "reactflow/dist/style.css";

import { useWorkflowStore } from "./store/workflowStore";
import { vscodeApi } from "./vscodeApi";

import { Toolbar } from "./components/Toolbar";
import { ActionPalette } from "./components/ActionPalette";
import { PropertiesPanel } from "./components/PropertiesPanel";
import { ActionNode } from "./components/nodes/ActionNode";
import {
  StartNode, EndKillNode,
  ForkNode, JoinNode, DecisionNode,
} from "./components/nodes/ControlNodes";
import { NodeData } from "./types";

const nodeTypes: NodeTypes = {
  actionNode: ActionNode,
  startNode: StartNode,
  endKillNode: EndKillNode,
  forkNode: ForkNode,
  joinNode: JoinNode,
  decisionNode: DecisionNode,
};

function Canvas({ lockNodes }: { lockNodes: boolean }) {
  const {
    nodes, edges,
    setNodes, updateNodesLayout, setEdges,
    addActionNode, setSelectedNode,
  } = useWorkflowStore();

  const { screenToFlowPosition } = useReactFlow();
  const canvasRef = useRef<HTMLDivElement>(null);

  const onDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
  }, []);

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      const type = e.dataTransfer.getData("application/oozie-node-type") as NodeData["type"];
      if (!type) return;
      const position = screenToFlowPosition({ x: e.clientX, y: e.clientY });
      addActionNode(type, position);
    },
    [addActionNode, screenToFlowPosition]
  );

  return (
    <div
      ref={canvasRef}
      style={{ flex: 1, height: "100%", background: "#181825" }}
      onDragOver={onDragOver}
      onDrop={onDrop}
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        nodesDraggable={!lockNodes}
        onNodesChange={(changes) => {
          const filteredChanges = changes.filter((c) => {
            if (c.type === "remove") {
              const node = nodes.find((n) => n.id === c.id);
              if (node && ["start", "end", "kill", "end_kill"].includes(node.data.type)) return false;
            }
            return true;
          });

          const hasMeaningfulChange = filteredChanges.some((c) => c.type === "remove");
          const updated = applyNodeChanges(filteredChanges, nodes);

          if (hasMeaningfulChange) {
            setNodes(updated);
          } else {
            updateNodesLayout(updated);
          }
        }}
        onEdgesChange={(changes: EdgeChange[]) => {
          // Block manual edge deletions — edges are managed by PropertiesPanel only
          const filtered = changes.filter((c) => c.type !== "remove");
          if (filtered.length === 0) return;
          const updated = applyEdgeChanges(filtered, edges);
          setEdges(updated);
        }}
        // No onConnect — manual edge creation is disabled
        onNodeClick={(_, node) => setSelectedNode(node.id)}
        onPaneClick={() => setSelectedNode(null)}
        fitView
        elevateEdgesOnSelect
        deleteKeyCode={["Backspace", "Delete"]}
        style={{ background: "#181825" }}
      >
        <Background color="#313244" gap={20} />
      </ReactFlow>
    </div>
  );
}

const MIN_PANEL_RATIO = 0.30;
const MAX_PANEL_RATIO = 0.5;
const computeMinWidth = () => Math.floor(window.innerWidth * MIN_PANEL_RATIO);

export function App() {
  const { loadFromYaml, lockNodes } = useWorkflowStore((s) => ({
    loadFromYaml: s.loadFromYaml,
    lockNodes: s.lockNodes,
  }));

  const [rightWidth, setRightWidth] = useState(() => computeMinWidth());
  const isDragging = useRef(false);
  const startX = useRef(0);
  const startWidth = useRef(0);

  const onHandleMouseDown = useCallback((e: React.MouseEvent) => {
    isDragging.current = true;
    startX.current = e.clientX;
    startWidth.current = rightWidth;
    e.preventDefault();
  }, [rightWidth]);

  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      if (!isDragging.current) return;
      const dx = startX.current - e.clientX;
      const minWidth = computeMinWidth();
      const maxWidth = Math.floor(window.innerWidth * MAX_PANEL_RATIO);
      const newWidth = Math.max(minWidth, Math.min(maxWidth, startWidth.current + dx));
      setRightWidth(newWidth);
    };
    const onMouseUp = () => { isDragging.current = false; };
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };
  }, []);

  useEffect(() => {
    const handler = (event: MessageEvent<{ type: string; yaml?: string; globalProps?: Record<string, string>; globalPropsFilePath?: string }>) => {
      if (event.data.type === "load" && event.data.yaml) {
        try {
          loadFromYaml(event.data.yaml, event.data.globalPropsFilePath, event.data.globalProps);
        } catch (err) {
          console.error("[App] Failed to parse YAML:", err);
        }
      }
    };
    window.addEventListener("message", handler);
    vscodeApi.postMessage({ type: "ready" });
    return () => window.removeEventListener("message", handler);
  }, [loadFromYaml]);

  return (
    <div style={{ display: "flex", flexDirection: "column", width: "100vw", height: "100vh", overflow: "hidden" }}>
      <Toolbar />
      <div style={{ display: "flex", flex: 1, overflow: "hidden" }}>
        <ActionPalette />
        <Canvas lockNodes={lockNodes} />

        {/* Drag handle */}
        <div
          onMouseDown={onHandleMouseDown}
          style={{
            width: 4,
            cursor: "col-resize",
            background: "#313244",
            flexShrink: 0,
            transition: "background 0.1s",
          }}
          onMouseEnter={(e) => { (e.currentTarget as HTMLDivElement).style.background = "#585b70"; }}
          onMouseLeave={(e) => { (e.currentTarget as HTMLDivElement).style.background = "#313244"; }}
        />

        <PropertiesPanel width={rightWidth} />
      </div>
    </div>
  );
}
