// Close `ci-alert` issues opened for a workflow once that workflow succeeds.
//
// Env: GH_TOKEN (GITHUB_TOKEN), GH_REPOSITORY, WORKFLOW_NAME, RUN_URL, DRY_RUN=1
// Only issues whose title starts with `CI failure: <WORKFLOW_NAME> (` are
// touched, so a green nightly run never closes a deploy alert and vice versa.
// Never fails the workflow.
const dryRun = process.env.DRY_RUN === "1";
const repo = process.env.GH_REPOSITORY || "";
const workflow = process.env.WORKFLOW_NAME || "";
const runUrl = process.env.RUN_URL || "";
const token = process.env.GH_TOKEN || "";

if (!repo || !token || !workflow) {
  console.log("ci-alert-close: missing GH_REPOSITORY, GH_TOKEN or WORKFLOW_NAME — nothing to do");
  process.exit(0);
}

const headers = {
  Authorization: `Bearer ${token}`,
  Accept: "application/vnd.github+json",
  "Content-Type": "application/json",
};
const prefix = `CI failure: ${workflow} (`;

try {
  const listResponse = await fetch(
    `https://api.github.com/repos/${repo}/issues?state=open&labels=ci-alert&per_page=100`,
    { headers },
  );
  const issues = await listResponse.json();
  if (!Array.isArray(issues)) {
    console.log(`ci-alert-close: list failed ${listResponse.status} ${JSON.stringify(issues).slice(0, 200)}`);
    process.exit(0);
  }
  const matches = issues.filter((issue) => typeof issue?.title === "string" && issue.title.startsWith(prefix) && !issue.pull_request);
  let closed = 0;
  for (const issue of matches) {
    if (dryRun) {
      console.log(`[dry-run] would close #${issue.number} ${issue.title}`);
      closed += 1;
      continue;
    }
    await fetch(`https://api.github.com/repos/${repo}/issues/${issue.number}/comments`, {
      method: "POST",
      headers,
      body: JSON.stringify({ body: `Resolved — the workflow succeeded again: ${runUrl}` }),
    });
    const patch = await fetch(`https://api.github.com/repos/${repo}/issues/${issue.number}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ state: "closed", state_reason: "completed" }),
    });
    if (patch.ok) closed += 1;
    console.log(`issue #${issue.number}: ${patch.status}`);
  }
  console.log(JSON.stringify({ workflow, open: issues.length, matched: matches.length, closed }));
} catch (error) {
  console.log(`ci-alert-close: ${String(error?.message || error)}`);
}
process.exit(0);
