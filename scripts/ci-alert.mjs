// CI failure alert. Posts to Slack when SLACK_WEBHOOK_URL is configured, and
// otherwise (or additionally) opens a GitHub issue labelled ci-alert so the
// failure is recorded and visible. Never fails the workflow.
//
// Env: GH_TOKEN (GITHUB_TOKEN), GH_REPOSITORY, WORKFLOW_NAME, RUN_URL,
//      FAILED_JOB, SLACK_WEBHOOK_URL (optional), DRY_RUN=1
const dryRun = process.env.DRY_RUN === "1";
const repo = process.env.GH_REPOSITORY || "";
const workflow = process.env.WORKFLOW_NAME || "CI";
const runUrl = process.env.RUN_URL || "";
const job = process.env.FAILED_JOB || "unknown";
const slack = process.env.SLACK_WEBHOOK_URL || "";
const token = process.env.GH_TOKEN || "";

const text = `❌ ${workflow} failed (${job})\n${runUrl}`;
const body = `Workflow **${workflow}** failed.\n\n- Job: \`${job}\`\n- Run: ${runUrl}`;
let delivered = false;

if (slack) {
  if (dryRun) {
    console.log(`[dry-run] slack: ${text}`);
    delivered = true;
  } else {
    const response = await fetch(slack, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text }),
    });
    console.log(`slack: ${response.status}`);
    delivered = response.ok || delivered;
  }
}

if (repo && token) {
  const title = `CI failure: ${workflow} (${job})`;
  if (dryRun) {
    console.log(`[dry-run] github issue: ${title}`);
  } else {
    const response = await fetch(`https://api.github.com/repos/${repo}/issues`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ title, body, labels: ["ci-alert"] }),
    });
    const payload = await response.json().catch(() => ({}));
    console.log(`github issue: ${response.status} ${payload.html_url || payload.message || ""}`);
    delivered = response.ok || delivered;
  }
}

if (!delivered) {
  console.log("no alert channel configured (set SLACK_WEBHOOK_URL or GH_TOKEN)");
}
process.exit(0);
