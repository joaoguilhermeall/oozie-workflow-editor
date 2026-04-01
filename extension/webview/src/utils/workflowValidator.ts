import { Node, Edge } from "reactflow";
import { NodeData } from "../types";

export interface ValidationError {
  nodeId: string;
  nodeName: string;
  message: string;
}

export function validateWorkflow(nodes: Node<NodeData>[], edges: Edge[]): ValidationError[] {
  const errors: ValidationError[] = [];
  const nameToId: Record<string, string> = {};

  // Check for duplicate names
  const seen = new Set<string>();
  for (const node of nodes) {
    const name = node.data.name;
    if (seen.has(name)) {
      errors.push({ nodeId: node.id, nodeName: name, message: `Nome duplicado "${name}" — cada action deve ter um nome único` });
    }
    seen.add(name);
    nameToId[name] = node.id;
  }

  const hasIncomingEdge = (id: string) => edges.some((e) => e.target === id);
  const hasOutgoingOk = (id: string) => edges.some((e) => e.source === id && e.sourceHandle === "ok");

  for (const node of nodes) {
    const { type, name } = node.data;

    if (type === "start") continue;

    // Every non-start node must have at least one incoming edge
    if (!hasIncomingEdge(node.id)) {
      errors.push({ nodeId: node.id, nodeName: name, message: `"${name}" não tem conexão de entrada` });
    }

    if (type === "end_kill" || type === "end" || type === "kill") continue;

    // Every executable action needs an outgoing ok edge OR an ok target set in data
    const okTarget = (node.data as { ok?: string }).ok;
    if (okTarget && !nameToId[okTarget] && okTarget !== "End") {
      errors.push({ nodeId: node.id, nodeName: name, message: `"${name}": target de sucesso "${okTarget}" não existe` });
    }

    if (type === "fork") {
      const paths = (node.data as { paths: string[] }).paths ?? [];
      if (paths.length < 2) {
        errors.push({ nodeId: node.id, nodeName: name, message: `Fork "${name}" precisa de pelo menos 2 caminhos` });
      }
      for (const p of paths) {
        if (!nameToId[p]) {
          errors.push({ nodeId: node.id, nodeName: name, message: `Fork "${name}": caminho "${p}" não existe` });
        }
      }
      continue;
    }

    if (type === "join") {
      const to = (node.data as { to: string }).to;
      if (!to || (!nameToId[to] && to !== "End")) {
        errors.push({ nodeId: node.id, nodeName: name, message: `Join "${name}": destino "${to}" não existe` });
      }
      continue;
    }

    if (type === "decision") {
      const cases = (node.data as { cases: { to: string }[]; default: string }).cases ?? [];
      const def = (node.data as { default: string }).default;
      if (cases.length === 0) {
        errors.push({ nodeId: node.id, nodeName: name, message: `Decision "${name}" precisa de pelo menos 1 caso` });
      }
      if (!def || (!nameToId[def] && def !== "End")) {
        errors.push({ nodeId: node.id, nodeName: name, message: `Decision "${name}": default "${def}" não existe` });
      }
      continue;
    }

    // Regular actions: must have outgoing ok edge (or target set)
    if (!hasOutgoingOk(node.id) && !okTarget) {
      errors.push({ nodeId: node.id, nodeName: name, message: `"${name}" não tem conexão de saída (success)` });
    }
  }

  return errors;
}
