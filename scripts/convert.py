#!/usr/bin/env python3
"""Convert a .oozie.yaml file into Oozie deployment artifacts.

Usage:
    python scripts/convert.py workflow.oozie.yaml --output-dir ./output/

Generates:
    output/workflow.xml
    output/coordinator.xml  (only if schedule is defined)
    output/job.properties
"""
from __future__ import annotations

import argparse
import os
import sys

import yaml

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from validator.models import OozieWorkflow
from scripts.generators import (
    generate_workflow_xml,
    generate_coordinator_xml,
    generate_job_properties,
)


def convert(yaml_path: str, output_dir: str) -> None:
    with open(yaml_path, "r", encoding="utf-8") as fh:
        raw = yaml.safe_load(fh)

    wf = OozieWorkflow.model_validate(raw)

    os.makedirs(output_dir, exist_ok=True)

    # workflow.xml
    wf_xml = generate_workflow_xml(wf)
    wf_xml_path = os.path.join(output_dir, "workflow.xml")
    with open(wf_xml_path, "w", encoding="utf-8") as fh:
        fh.write(wf_xml)
    print(f"  workflow.xml  → {wf_xml_path}")

    # coordinator.xml (optional)
    coord_xml = generate_coordinator_xml(wf)
    if coord_xml:
        coord_path = os.path.join(output_dir, "coordinator.xml")
        with open(coord_path, "w", encoding="utf-8") as fh:
            fh.write(coord_xml)
        print(f"  coordinator.xml → {coord_path}")

    # job.properties
    props = generate_job_properties(wf)
    props_path = os.path.join(output_dir, "job.properties")
    with open(props_path, "w", encoding="utf-8") as fh:
        fh.write(props)
    print(f"  job.properties  → {props_path}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Convert .oozie.yaml to Oozie XML artifacts")
    parser.add_argument("yaml_file", help="Path to the .oozie.yaml file")
    parser.add_argument(
        "--output-dir",
        default="./deploy-output",
        help="Directory for generated artifacts (default: ./deploy-output)",
    )
    args = parser.parse_args()

    print(f"Converting {args.yaml_file} ...")
    convert(args.yaml_file, args.output_dir)
    print("Done.")


if __name__ == "__main__":
    main()
