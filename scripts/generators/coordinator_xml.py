"""Generate Oozie coordinator.xml from an OozieWorkflow model."""
from __future__ import annotations

import io
import sys
import os
import xml.etree.ElementTree as ET

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))

from validator.models import OozieWorkflow


def _indent(elem: ET.Element, level: int = 0) -> None:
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


def generate_coordinator_xml(wf: OozieWorkflow) -> str | None:
    """Return coordinator.xml string, or None if no schedule is defined."""
    if not wf.schedule:
        return None

    sched = wf.schedule
    wf_app_path = wf.get_wf_app_path()

    root = ET.Element(
        "coordinator-app",
        name=f"sch_{wf.name}",
        frequency=sched.frequency,
        start=sched.start,
        end=sched.end,
        timezone=sched.timezone,
        xmlns="uri:oozie:coordinator:0.2",
    )

    controls = ET.SubElement(root, "controls")
    _sub(controls, "execution", sched.execution.value)

    action = ET.SubElement(root, "action")
    workflow_el = ET.SubElement(action, "workflow")
    _sub(workflow_el, "app-path", f"{wf_app_path}/workflow.xml")

    config = ET.SubElement(workflow_el, "configuration")

    # pass all properties through to the workflow
    for k, v in wf.properties.items():
        prop = ET.SubElement(config, "property")
        _sub(prop, "name", k)
        _sub(prop, "value", str(v))

    # always include oozie.use.system.libpath
    if "oozie.use.system.libpath" not in wf.properties:
        prop = ET.SubElement(config, "property")
        _sub(prop, "name", "oozie.use.system.libpath")
        _sub(prop, "value", "True")

    _indent(root)

    buf = io.StringIO()
    tree = ET.ElementTree(root)
    tree.write(buf, encoding="unicode", xml_declaration=True)
    return buf.getvalue()
