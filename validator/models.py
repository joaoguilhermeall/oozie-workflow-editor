"""Pydantic v2 models for Apache Oozie workflow YAML schema."""
from __future__ import annotations

from typing import Annotated, Any, Dict, List, Literal, Optional, Union
from enum import Enum

from pydantic import BaseModel, Field, field_validator, model_validator


# ---------------------------------------------------------------------------
# Enums
# ---------------------------------------------------------------------------

class ScheduleStatus(str, Enum):
    RUNNING = "RUNNING"
    PAUSED = "PAUSED"


class ScheduleExecution(str, Enum):
    FIFO = "FIFO"
    LIFO = "LIFO"
    LAST_ONLY = "LAST_ONLY"
    NONE = "NONE"


class RetryPolicy(str, Enum):
    PERIODIC = "periodic"


# ---------------------------------------------------------------------------
# Sub-models
# ---------------------------------------------------------------------------

class ScheduleConfig(BaseModel):
    frequency: str
    start: Optional[str] = None   # resolved at deploy time — not required in YAML
    end: str
    timezone: str = "UTC"
    status: ScheduleStatus = ScheduleStatus.RUNNING
    execution: ScheduleExecution = ScheduleExecution.FIFO


class CredentialConfig(BaseModel):
    type: str
    properties: Dict[str, str] = {}


class DecisionCase(BaseModel):
    condition: str
    to: str


class KillEmailConfig(BaseModel):
    to: List[str]
    cc: List[str] = []
    bcc: List[str] = []
    subject: str
    custom_message: Optional[str] = None


class KillConfig(BaseModel):
    name: str = "Kill"
    email: Optional[KillEmailConfig] = None


class GitConfig(BaseModel):
    enabled: bool = False
    repository: str = ""
    use_token: bool = False
    token: str = ""
    reference: str = "main"


# ---------------------------------------------------------------------------
# Action models (discriminated union on `type`)
# ---------------------------------------------------------------------------

class ShellScriptAction(BaseModel):
    type: Literal["shell_script"]
    name: str
    description: Optional[str] = None
    script: str
    files: List[str] = []
    parameters: List[str] = []
    env_vars: Dict[str, str] = {}
    capture_output: bool = False
    retry_max: int = 0
    retry_interval: int = 10
    retry_policy: RetryPolicy = RetryPolicy.PERIODIC
    ok: str = "End"
    error: str = "Kill"


class HiveScriptAction(BaseModel):
    type: Literal["hive_script"]
    name: str
    description: Optional[str] = None
    script: str
    credentials: List[str] = ["hcat", "hive2"]
    job_xml: Optional[str] = None
    parameters: List[str] = []
    files: List[str] = []
    retry_max: int = 0
    retry_interval: int = 10
    retry_policy: RetryPolicy = RetryPolicy.PERIODIC
    ok: str = "End"
    error: str = "Kill"


class EmailAction(BaseModel):
    type: Literal["email"]
    name: str
    description: Optional[str] = None
    to: str
    cc: Optional[str] = None
    subject: str
    body: str
    content_type: str = "text/plain"
    retry_max: int = 0
    retry_interval: int = 10
    retry_policy: RetryPolicy = RetryPolicy.PERIODIC
    ok: str = "End"
    error: str = "Kill"


class GitShellScriptAction(BaseModel):
    type: Literal["git_shell_script"]
    name: str
    description: Optional[str] = None
    script: str
    ref: str = "HEAD"
    parameters: List[str] = []
    files: List[str] = []
    resources: List[str] = []
    env_vars: Dict[str, str] = {}
    capture_output: bool = False
    retry_max: int = 0
    retry_interval: int = 10
    retry_policy: RetryPolicy = RetryPolicy.PERIODIC
    ok: str = "End"
    error: str = "Kill"


class ForkAction(BaseModel):
    type: Literal["fork"]
    name: str
    paths: List[str]


class JoinAction(BaseModel):
    type: Literal["join"]
    name: str
    to: str


class DecisionAction(BaseModel):
    type: Literal["decision"]
    name: str
    cases: List[DecisionCase]
    default: str


# Discriminated union — the `type` field routes to the correct model
ActionType = Annotated[
    Union[
        ShellScriptAction,
        HiveScriptAction,
        EmailAction,
        GitShellScriptAction,
        ForkAction,
        JoinAction,
        DecisionAction,
    ],
    Field(discriminator="type"),
]


# ---------------------------------------------------------------------------
# Workflow config
# ---------------------------------------------------------------------------

class WorkflowConfig(BaseModel):
    app_path: Optional[str] = None
    kill: KillConfig = Field(default_factory=KillConfig)
    actions: List[ActionType] = []

    @model_validator(mode="after")
    def validate_fork_join_pairs(self) -> "WorkflowConfig":
        forks = {a.name for a in self.actions if a.type == "fork"}
        joins = {a.name for a in self.actions if a.type == "join"}
        if forks and not joins:
            raise ValueError("Every fork must have at least one corresponding join")
        return self


# ---------------------------------------------------------------------------
# Top-level model
# ---------------------------------------------------------------------------

class OozieWorkflow(BaseModel):
    name: str
    description: Optional[str] = None
    global_properties_path: Optional[str] = None
    git_config: Optional[GitConfig] = None
    schedule: Optional[ScheduleConfig] = None
    properties: Dict[str, Any] = {}
    env_vars: Dict[str, str] = {}
    credentials: Dict[str, CredentialConfig] = {}
    workflow: WorkflowConfig

    @field_validator("name")
    @classmethod
    def name_no_spaces(cls, v: str) -> str:
        if " " in v:
            raise ValueError("Workflow name must not contain spaces")
        return v

    def has_git_actions(self) -> bool:
        return any(a.type == "git_shell_script" for a in self.workflow.actions)

    def get_wf_app_path(self) -> str:
        return str(
            self.properties.get(
                "wf_application_path",
                f"/user/oozie/workflows/{self.name}",
            )
        )
