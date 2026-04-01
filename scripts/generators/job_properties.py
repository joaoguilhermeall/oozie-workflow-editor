"""Generate job.properties from an OozieWorkflow model."""
from __future__ import annotations

import sys
import os
from typing import Any

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))

from validator.models import OozieWorkflow


def generate_job_properties(wf: OozieWorkflow) -> str:
    """Return job.properties content as a string."""
    lines: list[str] = []

    wf_app_path = wf.get_wf_app_path()

    # standard Oozie properties first
    std_keys = ["nameNode", "jobTracker", "oozie.use.system.libpath", "security_enabled", "dryrun"]

    for k in std_keys:
        if k in wf.properties:
            lines.append(f"{k}={wf.properties[k]}")

    if wf.schedule:
        lines.append(f"start_date={wf.schedule.start}")
        lines.append(f"end_date={wf.schedule.end}")

    lines.append(f"wf_application_path={wf_app_path}")

    if wf.schedule:
        lines.append(f"oozie.coord.application.path={wf_app_path}/coordinator.xml")
    else:
        lines.append(f"oozie.wf.application.path={wf_app_path}/workflow.xml")

    # remaining custom properties
    skip = set(std_keys) | {"start_date", "end_date", "wf_application_path"}
    for k, v in wf.properties.items():
        if k not in skip:
            lines.append(f"{k}={v}")

    # git config as properties when enabled
    if wf.git_config and wf.git_config.enabled:
        lines.append(f"git_repository={wf.git_config.repository}")
        lines.append(f"git_reference={wf.git_config.reference}")
        if wf.git_config.use_token:
            lines.append("use_git_token=true")
            lines.append(f"git_token={wf.git_config.token}")

    # credentials block (same format as existing job.properties example)
    if wf.credentials:
        creds_dict: dict[str, Any] = {}
        for cred_name, cred in wf.credentials.items():
            creds_dict[cred_name] = {
                "xml_name": cred.type,
                "properties": list(cred.properties.items()),
            }
        lines.append(f"credentials={creds_dict!r}")

    return "\n".join(lines) + "\n"
