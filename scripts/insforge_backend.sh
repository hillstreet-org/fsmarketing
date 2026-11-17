#!/usr/bin/env bash
# InsForge project backend maintenance; runs inside the protected Actions checkout.
set -euo pipefail
set +x
if [[ -z "$INSFORGE_ACCESS_TOKEN" ]]; then
  echo "InsForge secret not configured" >&2
  exit 2
fi
MODE="$INSFORGE_BACKEND_OPERATION"
if [[ "$MODE" != inspect && "$MODE" != migrate && "$MODE" != audit ]]; then
  echo "Operation must be inspect, migrate, or audit" >&2
  exit 2
fi
PROJECT_ID="0720eca9-bdbc-467b-9519-e0e5070d669a"
ORG_ID="68416c41-a964-4dab-9149-9af1492a4c2c"
npx --yes @insforge/cli login --user-api-key "$INSFORGE_ACCESS_TOKEN" --json > /tmp/oa-login.json
npx --yes @insforge/cli link --project-id "$PROJECT_ID" --org-id "$ORG_ID" -y --json > /tmp/oa-link.json
test -f AGENTS.md || { echo "Missing CLI-generated AGENTS.md" >&2; exit 3; }
# InsForge guidance: load durable project memory before infrastructure changes.
npx --yes @insforge/cli memory list --json > /tmp/oa-memory-list.json || true
if [[ "$MODE" == migrate ]]; then
  # Applies ONLY versioned, reviewed local SQL migrations in migrations/.
  npx --yes @insforge/cli db migrations up --all --json > /tmp/oa-migrate.json
fi
if [[ "$MODE" == audit ]]; then
  npx --yes @insforge/cli diagnose advisor --json > /tmp/oa-advisor.json || true
fi
npx --yes @insforge/cli db migrations list --json > /tmp/oa-migrations.json
npx --yes @insforge/cli db query \
  "SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_name IN ('jobs','studio_settings','api_tokens','mcp_integrations','oa_products','oa_assets','oa_video_projects','oa_render_outputs','oa_approval_events','oa_publication_jobs') ORDER BY table_name" \
  --json > /tmp/oa-tables.json
npx --yes @insforge/cli db query \
  "SELECT table_name,column_name,data_type,udt_name FROM information_schema.columns WHERE table_schema='public' AND table_name IN ('jobs','studio_settings','api_tokens','mcp_integrations','oa_products','oa_assets','oa_video_projects','oa_render_outputs','oa_approval_events','oa_publication_jobs') AND column_name IN ('id','product_id','project_id','owner_id') ORDER BY table_name,column_name" \
  --json > /tmp/oa-columns.json
python3 - <<'PY'
import json, os
from pathlib import Path
expected={"jobs","studio_settings","api_tokens","mcp_integrations","oa_products","oa_assets","oa_video_projects","oa_render_outputs","oa_approval_events","oa_publication_jobs"}
raw_tables=json.loads(Path("/tmp/oa-tables.json").read_text())
raw_columns=json.loads(Path("/tmp/oa-columns.json").read_text())
def find_rows(obj, fields):
    rows=[]
    if isinstance(obj,dict):
        if "table_name" in obj and isinstance(obj["table_name"],str):
            rows.append({k:str(obj[k]) for k in fields if k in obj and isinstance(obj[k],(str,int))})
        for value in obj.values(): rows.extend(find_rows(value,fields))
    elif isinstance(obj,list):
        for value in obj: rows.extend(find_rows(value,fields))
    return rows
table_rows=find_rows(raw_tables,["table_name"])
columns=find_rows(raw_columns,["table_name","column_name","data_type","udt_name"])
found=sorted({r["table_name"] for r in table_rows if r["table_name"] in expected})
missing=sorted(expected-set(found))
report={"project":"open-affiliate","project_id":"0720eca9-bdbc-467b-9519-e0e5070d669a",
        "operation":os.environ.get("INSFORGE_BACKEND_OPERATION","unknown"),
        "expected_tables":len(expected),"found_tables":found,"missing_tables":missing,
        "column_types":[x for x in columns if x.get("table_name") in expected],
        "table_response_top_level_keys":sorted(raw_tables.keys()) if isinstance(raw_tables,dict) else [],
        "column_response_top_level_keys":sorted(raw_columns.keys()) if isinstance(raw_columns,dict) else [],
        "inspection_succeeded":True}
Path("insforge-backend-safe-report.json").write_text(json.dumps(report,indent=2)+"\n")
print("InsForge safe schema verification:",len(found),"of",len(expected),"application tables")
if report["operation"]=="migrate" and missing:
    raise SystemExit("Migration did not create all expected application tables")
PY
echo "InsForge operation complete; credential-bearing CLI output excluded from artifacts."
