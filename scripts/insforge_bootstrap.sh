#!/usr/bin/env bash
# InsForge CLI bootstrap; use only inside the approved repository checkout.
set -euo pipefail
if [[ -z "$INSFORGE_ACCESS_TOKEN" ]]; then
  echo "Missing InsForge Actions secret" >&2
  exit 2
fi
if [[ -z "$INSFORGE_OPERATION" ]]; then INSFORGE_OPERATION=inspect; fi
if [[ -z "$INSFORGE_REGION" ]]; then INSFORGE_REGION=ap-southeast; fi

if [[ "$INSFORGE_OPERATION" != "inspect" && "$INSFORGE_OPERATION" != "create" && "$INSFORGE_OPERATION" != "link" ]]; then
  echo "Unsupported operation" >&2
  exit 2
fi

# Headless API-key login is required; without it the CLI starts browser OAuth.
# GitHub masks registered secret values; do not enable shell xtrace.
set +x
npx --yes @insforge/cli login --user-api-key "$INSFORGE_ACCESS_TOKEN" --json > /tmp/insforge-login.json
npx --yes @insforge/cli whoami --json > /tmp/insforge-whoami.json

if [[ "$INSFORGE_OPERATION" == "inspect" ]]; then
  npx --yes @insforge/cli list --json > /tmp/insforge-list.json
  python3 - <<'PY'
import json
from pathlib import Path
value=json.loads(Path("/tmp/insforge-list.json").read_text())
allowed={"id","name","slug","region","status","org_id","project_id",
         "orgId","projectId","organizationId","organizations","projects","data"}
def safe(obj):
    if isinstance(obj,dict): return {k:safe(v) for k,v in obj.items() if k in allowed}
    if isinstance(obj,list): return [safe(v) for v in obj]
    return obj if isinstance(obj,(str,int,float,bool)) or obj is None else None
Path("insforge-safe-report.json").write_text(json.dumps(safe(value),indent=2))
PY
  echo "InsForge read-only organization/project discovery completed."
  exit 0
fi

if [[ -z "$INSFORGE_ORG_ID" ]]; then
  echo "Select an organization ID from inspect artifact first" >&2
  exit 2
fi
if [[ "$INSFORGE_OPERATION" == "link" ]]; then
  if [[ -z "$INSFORGE_PROJECT_ID" ]]; then
    echo "A project ID is required for linking" >&2
    exit 2
  fi
  npx --yes @insforge/cli link --project-id "$INSFORGE_PROJECT_ID" --org-id "$INSFORGE_ORG_ID" -y --json > /tmp/insforge-operation.json
else
  npx --yes @insforge/cli create --name open-affiliate --org-id "$INSFORGE_ORG_ID" --region "$INSFORGE_REGION" -y --json > /tmp/insforge-operation.json
fi

npx --yes @insforge/cli current --json > /tmp/insforge-current.json
test -f AGENTS.md || { echo "InsForge did not generate AGENTS.md" >&2; exit 3; }
python3 - <<'PY'
from pathlib import Path
import re
p=Path("AGENTS.md")
text=p.read_text()
if re.search(r"uak_[A-Za-z0-9_-]{12,}",text) or re.search(r"postgres(?:ql)?://\S+:\S+@",text):
    raise SystemExit("Generated AGENTS.md contains a secret; artifact upload stopped.")
dirs=[Path(x) for x in (".agents",".claude",".cursor",".codex") if Path(x).is_dir()]
skills=[]
for d in dirs:
    skills += [str(p) for p in d.rglob("SKILL.md") if ".insforge" not in p.parts]
Path("insforge-safe-report.txt").write_text("Generated AGENTS.md verified.\nSkill paths:\n"+"\n".join(sorted(skills))+"\n")
PY
echo "InsForge linked. AGENTS.md and agent skill paths verified."
