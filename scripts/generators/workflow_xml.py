"""Generate Oozie workflow.xml from an OozieWorkflow model."""
from __future__ import annotations

import io
import os
import sys
import xml.etree.ElementTree as ET
from typing import Dict

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))

from validator.models import (
    OozieWorkflow,
    ShellScriptAction,
    HiveScriptAction,
    EmailAction,
    GitShellScriptAction,
    ForkAction,
    JoinAction,
    DecisionAction,
)


def _indent(elem: ET.Element, level: int = 0) -> None:
    """Add pretty-print indentation in-place (Python 3.9+ has ET.indent, kept for compat)."""
    pad = "\n" + "  " * level
    if len(elem):
        if not elem.text or not elem.text.strip():
            elem.text = pad + "  "
        if not elem.tail or not elem.tail.strip():
            elem.tail = pad
        for child in elem:
            _indent(child, level + 1)
        if not child.tail or not child.tail.strip():
            child.tail = pad
    else:
        if level and (not elem.tail or not elem.tail.strip()):
            elem.tail = pad


def _sub(parent: ET.Element, tag: str, text: str | None = None, **attrs: str) -> ET.Element:
    el = ET.SubElement(parent, tag, **attrs)
    if text is not None:
        el.text = text
    return el


def _retry_attrs(action) -> Dict[str, str]:
    """Return Oozie retry attributes dict for an action if retry_max > 0."""
    attrs: Dict[str, str] = {}
    if getattr(action, "retry_max", 0) > 0:
        attrs["retry-max"] = str(action.retry_max)
        attrs["retry-interval"] = str(action.retry_interval)
        attrs["retry-policy"] = "periodic"
    return attrs


# ---------------------------------------------------------------------------
# Per-action-type builders
# ---------------------------------------------------------------------------

def _build_shell_action(
    wf: OozieWorkflow,
    action: ShellScriptAction,
    parent: ET.Element,
) -> None:
    script_name = os.path.basename(action.script)
    shell = ET.SubElement(parent, "shell", xmlns="uri:oozie:shell-action:0.3")
    _sub(shell, "job-tracker", "${jobTracker}")
    _sub(shell, "name-node", "${nameNode}")
    _sub(shell, "exec", script_name)

    for param in action.parameters:
        _sub(shell, "argument", param)

    if action.capture_output:
        ET.SubElement(shell, "capture-output")

    for f in action.files:
        _sub(shell, "file", f)

    # global env_vars injected as shell env vars
    for k, v in wf.env_vars.items():
        _sub(shell, "env-var", f"{k}={v}")

    # action-specific env_vars override globals
    for k, v in action.env_vars.items():
        _sub(shell, "env-var", f"{k}={v}")


def _build_git_shell_action(
    wf: OozieWorkflow,
    action: GitShellScriptAction,
    parent: ET.Element,
) -> None:
    wf_app_path = wf.get_wf_app_path()
    shell = ET.SubElement(parent, "shell", xmlns="uri:oozie:shell-action:0.3")
    _sub(shell, "job-tracker", "${jobTracker}")
    _sub(shell, "name-node", "${nameNode}")
    _sub(shell, "exec", "git_bootstrap.sh")

    # argv[1]: relative script path
    _sub(shell, "argument", action.script)

    # argv[2]: git ref (omit if HEAD to keep backwards compat)
    if action.ref and action.ref != "HEAD":
        _sub(shell, "argument", action.ref)

    for param in action.parameters:
        _sub(shell, "argument", param)

    # bootstrap script deployed alongside workflow
    _sub(shell, "file", f"{wf_app_path}/git_bootstrap.sh#git_bootstrap.sh")

    for f in action.files:
        _sub(shell, "file", f)

    # git env-vars from git_config if enabled, fallback to properties
    if wf.git_config and wf.git_config.enabled:
        _sub(shell, "env-var", f"GIT_REPOSITORY={wf.git_config.repository}")
        _sub(shell, "env-var", f"GIT_REFERENCE={wf.git_config.reference}")
        if wf.git_config.use_token:
            _sub(shell, "env-var", f"GIT_TOKEN={wf.git_config.token}")
    else:
        _sub(shell, "env-var", "GIT_REPOSITORY=${git_repository}")
        if wf.properties.get("use_git_token", False):
            _sub(shell, "env-var", "GIT_TOKEN=${git_token}")

    # global env_vars
    for k, v in wf.env_vars.items():
        _sub(shell, "env-var", f"{k}={v}")

    # action-specific env_vars
    for k, v in action.env_vars.items():
        _sub(shell, "env-var", f"{k}={v}")

    if action.capture_output:
        ET.SubElement(shell, "capture-output")


def _build_hive_action(
    wf: OozieWorkflow,
    action: HiveScriptAction,
    parent: ET.Element,
) -> None:
    script_name = os.path.basename(action.script)
    hive = ET.SubElement(parent, "hive2", xmlns="uri:oozie:hive2-action:0.2")
    _sub(hive, "job-tracker", "${jobTracker}")
    _sub(hive, "name-node", "${nameNode}")

    # resolve JDBC URL from credentials
    jdbc_url = "${hive2_jdbc_url}"
    cred = wf.credentials.get("hive2")
    if cred:
        jdbc_url = cred.properties.get("hive2.jdbc.url", jdbc_url)

    _sub(hive, "jdbc-url", jdbc_url)
    ET.SubElement(hive, "password")
    _sub(hive, "script", script_name)

    for param in action.parameters:
        _sub(hive, "param", param)

    # script file reference
    _sub(hive, "file", f"{action.script}#{script_name}")

    for f in action.files:
        _sub(hive, "file", f)


def _build_email_action(action: EmailAction, parent: ET.Element) -> None:
    email = ET.SubElement(parent, "email", xmlns="uri:oozie:email-action:0.2")
    _sub(email, "to", action.to)
    if action.cc:
        _sub(email, "cc", action.cc)
    _sub(email, "subject", action.subject)
    _sub(email, "body", action.body)
    if action.content_type != "text/plain":
        _sub(email, "content_type", action.content_type)


def _build_kill_email(kill_cfg, root: ET.Element) -> None:
    """Build an email notification action that precedes the kill node."""
    email_cfg = kill_cfg.email
    kill_name = kill_cfg.name
    notify_name = f"{kill_name}-notify"

    default_body = (
        "Workflow ${wf:name()} (${wf:id()}) falhou.\n"
        "Nó de erro: ${wf:lastErrorNode()}\n"
        "Mensagem: ${wf:errorMessage(wf:lastErrorNode())}"
    )
    body = (
        default_body + "\n\n" + email_cfg.custom_message
        if email_cfg.custom_message
        else default_body
    )

    notify_el = ET.SubElement(root, "action", name=notify_name)
    email_el = ET.SubElement(notify_el, "email", xmlns="uri:oozie:email-action:0.2")

    _sub(email_el, "to", ", ".join(email_cfg.to))
    if email_cfg.cc:
        _sub(email_el, "cc", ", ".join(email_cfg.cc))
    if email_cfg.bcc:
        _sub(email_el, "bcc", ", ".join(email_cfg.bcc))
    _sub(email_el, "subject", email_cfg.subject)
    _sub(email_el, "body", body)

    _sub(notify_el, "ok", **{"to": kill_name})
    _sub(notify_el, "error", **{"to": kill_name})


# ---------------------------------------------------------------------------
# Public entry point
# ---------------------------------------------------------------------------

def generate_workflow_xml(wf: OozieWorkflow) -> str:
    """Return a formatted workflow.xml string for the given OozieWorkflow."""
    root = ET.Element(
        "workflow-app",
        name=wf.name,
        xmlns="uri:oozie:workflow:0.5",
    )

    # --- credentials block ---
    if wf.credentials:
        creds_el = ET.SubElement(root, "credentials")
        for cred_name, cred in wf.credentials.items():
            cred_el = ET.SubElement(
                creds_el, "credential", name=cred_name, type=cred.type
            )
            for prop_name, prop_val in cred.properties.items():
                prop_el = ET.SubElement(cred_el, "property")
                _sub(prop_el, "name", prop_name)
                _sub(prop_el, "value", prop_val)

    kill_cfg = wf.workflow.kill
    kill_name = kill_cfg.name

    # determine first action name for start node
    first_action = wf.workflow.actions[0].name if wf.workflow.actions else "End"
    _sub(root, "start", **{"to": first_action})

    # --- kill email notification action ---
    if kill_cfg.email:
        _build_kill_email(kill_cfg, root)

    # --- kill node ---
    kill_el = ET.SubElement(root, "kill", name=kill_name)
    _sub(
        kill_el,
        "message",
        "Workflow ${wf:name()} failed. Error: [${wf:errorMessage(wf:lastErrorNode())}]",
    )

    # --- action nodes ---
    for action in wf.workflow.actions:
        if isinstance(action, ForkAction):
            fork_el = ET.SubElement(root, "fork", name=action.name)
            for path in action.paths:
                ET.SubElement(fork_el, "path", start=path)
            continue

        if isinstance(action, JoinAction):
            ET.SubElement(root, "join", name=action.name, to=action.to)
            continue

        if isinstance(action, DecisionAction):
            dec_el = ET.SubElement(root, "decision", name=action.name)
            switch = ET.SubElement(dec_el, "switch")
            for case in action.cases:
                _sub(switch, "case", case.condition, **{"to": case.to})
            ET.SubElement(switch, "default", **{"to": action.default})
            continue

        # regular action node — build attributes including retry
        action_attrs: Dict[str, str] = {"name": action.name}
        if isinstance(action, HiveScriptAction) and action.credentials:
            action_attrs["cred"] = ",".join(action.credentials)
        action_attrs.update(_retry_attrs(action))

        action_el = ET.SubElement(root, "action", **action_attrs)

        if isinstance(action, ShellScriptAction):
            _build_shell_action(wf, action, action_el)
        elif isinstance(action, HiveScriptAction):
            _build_hive_action(wf, action, action_el)
        elif isinstance(action, EmailAction):
            _build_email_action(action, action_el)
        elif isinstance(action, GitShellScriptAction):
            _build_git_shell_action(wf, action, action_el)

        _sub(action_el, "ok", **{"to": action.ok})
        _sub(action_el, "error", **{"to": action.error})

    _sub(root, "end", **{"name": "End"})

    _indent(root)
    tree = ET.ElementTree(root)
    ET.register_namespace("", "uri:oozie:workflow:0.5")

    buf = io.StringIO()
    tree.write(buf, encoding="unicode", xml_declaration=True)
    return buf.getvalue()
