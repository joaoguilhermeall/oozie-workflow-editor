#!/usr/bin/env python3
"""Deploy an .oozie.yaml workflow to an Oozie cluster.

Authentication is via Kerberos using a keytab provisioned through
environment variables — no credentials are stored in the YAML file.

Required environment variables:
    KRB5_KEYTAB      Absolute path to the .keytab file
    KRB5_PRINCIPAL   Kerberos principal  (e.g. svc-oozie@KDC.EXAMPLE.COM)
    OOZIE_URL        Oozie REST endpoint (e.g. http://oozie:11000/oozie)
                     May also be set in the YAML properties as 'oozie_url'.

Usage:
    python scripts/deploy.py workflow.oozie.yaml [OPTIONS]

Options:
    --output-dir DIR      Where to write generated artifacts  (default: ./deploy-output)
    --dryrun              Convert + upload to HDFS but do NOT submit to Oozie
    --update COORD_ID     Update an existing coordinator instead of submitting new
    --skip-upload         Skip HDFS upload; go straight to Oozie submit
"""
from __future__ import annotations

import argparse
import os
import subprocess
import sys
import tempfile

import yaml

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from validator.models import OozieWorkflow, GitShellScriptAction
from scripts.generators import (
    generate_workflow_xml,
    generate_coordinator_xml,
    generate_job_properties,
)


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _run(cmd: list[str], **kwargs) -> subprocess.CompletedProcess:
    print(f"  $ {' '.join(cmd)}")
    return subprocess.run(cmd, check=True, **kwargs)


def _get_env(name: str) -> str:
    value = os.environ.get(name)
    if not value:
        print(f"ERROR: Required environment variable '{name}' is not set.", file=sys.stderr)
        sys.exit(1)
    return value


def _kinit(keytab: str, principal: str) -> None:
    print(f"Authenticating as {principal} ...")
    _run(["kinit", "-kt", keytab, principal])


def _ticket_valid() -> bool:
    result = subprocess.run(["klist", "-s"], capture_output=True)
    return result.returncode == 0


def _ensure_ticket(keytab: str, principal: str) -> None:
    """Re-authenticate if the Kerberos ticket has expired."""
    if not _ticket_valid():
        print("Kerberos ticket expired — re-authenticating ...")
        _kinit(keytab, principal)


def _hdfs_mkdir(path: str) -> None:
    _run(["hadoop", "fs", "-mkdir", "-p", path])


def _hdfs_put(local: str, remote: str) -> None:
    _run(["hadoop", "fs", "-put", "-f", local, remote])


def _is_local_path(path: str) -> bool:
    """Return True if path is local (not an HDFS URI or EL expression)."""
    return not (
        path.startswith("hdfs://")
        or path.startswith("${nameNode}")
        or path.startswith("${")
    )


# ---------------------------------------------------------------------------
# Core steps
# ---------------------------------------------------------------------------

def step_generate(wf: OozieWorkflow, output_dir: str) -> dict[str, str]:
    """Write XML artifacts to output_dir; return a dict of {artifact: path}."""
    os.makedirs(output_dir, exist_ok=True)
    artifacts: dict[str, str] = {}

    wf_xml = generate_workflow_xml(wf)
    wf_path = os.path.join(output_dir, "workflow.xml")
    with open(wf_path, "w", encoding="utf-8") as fh:
        fh.write(wf_xml)
    artifacts["workflow"] = wf_path
    print(f"  workflow.xml       → {wf_path}")

    coord_xml = generate_coordinator_xml(wf)
    if coord_xml:
        coord_path = os.path.join(output_dir, "coordinator.xml")
        with open(coord_path, "w", encoding="utf-8") as fh:
            fh.write(coord_xml)
        artifacts["coordinator"] = coord_path
        print(f"  coordinator.xml    → {coord_path}")

    props = generate_job_properties(wf)
    props_path = os.path.join(output_dir, "job.properties")
    with open(props_path, "w", encoding="utf-8") as fh:
        fh.write(props)
    artifacts["properties"] = props_path
    print(f"  job.properties     → {props_path}")

    return artifacts


def step_upload(
    wf: OozieWorkflow,
    artifacts: dict[str, str],
    keytab: str,
    principal: str,
) -> None:
    """Upload generated artifacts and referenced local scripts to HDFS."""
    wf_app_path = wf.get_wf_app_path()

    _ensure_ticket(keytab, principal)
    print(f"\nCreating HDFS directory {wf_app_path} ...")
    _hdfs_mkdir(wf_app_path)

    print("\nUploading artifacts ...")
    _hdfs_put(artifacts["workflow"], f"{wf_app_path}/workflow.xml")

    if "coordinator" in artifacts:
        _hdfs_put(artifacts["coordinator"], f"{wf_app_path}/coordinator.xml")

    # git_bootstrap.sh — upload if any GitShellScript actions present
    if wf.has_git_actions():
        bootstrap_local = os.path.join(
            os.path.dirname(os.path.abspath(__file__)), "git_bootstrap.sh"
        )
        if os.path.exists(bootstrap_local):
            _ensure_ticket(keytab, principal)
            _hdfs_put(bootstrap_local, f"{wf_app_path}/git_bootstrap.sh")
        else:
            print(
                f"  WARNING: git_bootstrap.sh not found at {bootstrap_local}; "
                "skipping upload.",
                file=sys.stderr,
            )

    # upload local script files referenced in actions
    print("\nUploading local script files ...")
    for action in wf.workflow.actions:
        script_path: str | None = getattr(action, "script", None)
        if script_path and _is_local_path(script_path):
            if os.path.exists(script_path):
                _ensure_ticket(keytab, principal)
                remote = f"{wf_app_path}/{os.path.basename(script_path)}"
                _hdfs_put(script_path, remote)
            else:
                print(
                    f"  WARNING: Local script not found: {script_path}",
                    file=sys.stderr,
                )


def step_submit(
    wf: OozieWorkflow,
    artifacts: dict[str, str],
    oozie_url: str,
    keytab: str,
    principal: str,
    update_coord_id: str | None,
) -> None:
    """Submit or update the Oozie job."""
    _ensure_ticket(keytab, principal)

    props_path = artifacts["properties"]
    has_coordinator = "coordinator" in artifacts

    if update_coord_id:
        print(f"\nUpdating existing coordinator {update_coord_id} ...")
        change_values = []
        if wf.schedule:
            change_values.append(f"endtime={wf.schedule.end}")
        if change_values:
            _run([
                "oozie", "job",
                "-oozie", oozie_url,
                "-change", update_coord_id,
                "-value", ";".join(change_values),
            ])
        else:
            print("  Nothing to update in coordinator.")
    else:
        print(f"\nSubmitting {'coordinator' if has_coordinator else 'workflow'} to Oozie ...")
        result = _run(
            [
                "oozie", "job",
                "-oozie", oozie_url,
                "-config", props_path,
                "-run",
            ],
            capture_output=True,
            text=True,
        )
        job_id = result.stdout.strip()
        print(f"\nOozie job submitted successfully.")
        print(f"Job ID: {job_id}")


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------

def main() -> None:
    parser = argparse.ArgumentParser(
        description="Deploy .oozie.yaml to an Oozie cluster via Kerberos"
    )
    parser.add_argument("yaml_file", help="Path to the .oozie.yaml file")
    parser.add_argument(
        "--output-dir",
        default="./deploy-output",
        help="Directory for generated artifacts (default: ./deploy-output)",
    )
    parser.add_argument(
        "--dryrun",
        action="store_true",
        help="Convert + upload to HDFS but do not submit to Oozie",
    )
    parser.add_argument(
        "--update",
        metavar="COORD_ID",
        default=None,
        help="Update an existing coordinator instead of submitting new",
    )
    parser.add_argument(
        "--skip-upload",
        action="store_true",
        help="Skip HDFS upload; go straight to Oozie submit",
    )
    args = parser.parse_args()

    # --- resolve required env vars ---
    keytab = _get_env("KRB5_KEYTAB")
    principal = _get_env("KRB5_PRINCIPAL")

    # OOZIE_URL can be in env or in YAML properties
    oozie_url_env = os.environ.get("OOZIE_URL", "")

    if not os.path.isfile(keytab):
        print(f"ERROR: Keytab file not found: {keytab}", file=sys.stderr)
        sys.exit(1)

    # --- load + validate YAML ---
    print(f"Loading {args.yaml_file} ...")
    with open(args.yaml_file, "r", encoding="utf-8") as fh:
        raw = yaml.safe_load(fh)

    wf = OozieWorkflow.model_validate(raw)

    # resolve oozie URL (env takes precedence over YAML property)
    oozie_url = oozie_url_env or str(wf.properties.get("oozie_url", ""))
    if not oozie_url and not args.dryrun:
        print(
            "ERROR: OOZIE_URL environment variable is not set and 'oozie_url' is not "
            "in workflow properties.",
            file=sys.stderr,
        )
        sys.exit(1)

    # --- authenticate ---
    _kinit(keytab, principal)

    # --- generate artifacts ---
    print("\nGenerating artifacts ...")
    artifacts = step_generate(wf, args.output_dir)

    # --- upload to HDFS ---
    if not args.skip_upload:
        step_upload(wf, artifacts, keytab, principal)
    else:
        print("\nSkipping HDFS upload (--skip-upload).")

    # --- submit ---
    if args.dryrun:
        print("\n--dryrun: skipping Oozie submission.")
    else:
        step_submit(wf, artifacts, oozie_url, keytab, principal, args.update)

    print("\nDeploy complete.")


if __name__ == "__main__":
    main()
