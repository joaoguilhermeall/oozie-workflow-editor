import dagre from "dagre";
import { Node, Edge } from "reactflow";
import { NodeData } from "../types";

const NODE_WIDTH = 220;
const NODE_HEIGHT = 90;
const CONTROL_WIDTH = 130;
const CONTROL_HEIGHT = 44;

function nodeSize(type: string): { w: number; h: number } {
  if (["startNode", "endNode", "killNode", "endKillNode", "forkNode", "joinNode"].includes(type)) {
    return { w: CONTROL_WIDTH, h: CONTROL_HEIGHT };
  }
  if (type === "decisionNode") {
    return { w: 150, h: 60 };
  }
  return { w: NODE_WIDTH, h: NODE_HEIGHT };
}

export function applyDagreLayout(
  nodes: Node<NodeData>[],
  edges: Edge[]
): Node<NodeData>[] {
  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({ rankdir: "TB", nodesep: 60, ranksep: 80 });

  nodes.forEach((n) => {
    const { w, h } = nodeSize(n.type ?? "actionNode");
    g.setNode(n.id, { width: w, height: h });
  });

  edges.forEach((e) => {
    g.setEdge(e.source, e.target);
  });

  dagre.layout(g);

  return nodes.map((n) => {
    const pos = g.node(n.id);
    const { w, h } = nodeSize(n.type ?? "actionNode");
    return {
      ...n,
      position: {
        x: pos.x - w / 2,
        y: pos.y - h / 2,
      },
    };
  });
}
