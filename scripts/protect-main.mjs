// Apply the branch-protection rule for `main`:
//   - REQUIRED_APPROVALS approving reviews (default 1), from a CODEOWNER
//   - the `a2a-tests` check must pass
//   - admins are subject to the rule
//   - force pushes and deletions are blocked
//
// Run once with a token that has admin on the repository:
//   GH_TOKEN=... GH_REPOSITORY=hillstreet-org/fsmarketing node scripts/protect-main.mjs
//
// Idempotent: PUT replaces the rule, so re-running is safe.
const repo = process.env.GH_REPOSITORY || "hillstreet-org/fsmarketing";
const token = process.env.GH_TOKEN || "";
const dryRun = process.env.DRY_RUN === "1";
// Approvals required on a PR. Default 1; set 0 for a single-maintainer repo
// where the only collaborator cannot approve their own pull requests.
const requiredApprovals = Number(process.env.REQUIRED_APPROVALS ?? 1);

if (!token) {
  console.error("GH_TOKEN is required (needs admin on the repository)");
  process.exit(2);
}

const body = {
  required_status_checks: { strict: false, contexts: ["a2a-tests"] },
  enforce_admins: true,
  required_pull_request_reviews: {
    dismiss_stale_reviews: true,
    require_code_owner_reviews: true,
    required_approving_review_count: requiredApprovals,
    require_last_push_approval: false,
  },
  restrictions: null,
  required_linear_history: false,
  allow_force_pushes: false,
  allow_deletions: false,
  block_creations: false,
  required_conversation_resolution: true,
  lock_branch: false,
  allow_fork_syncing: false,
};

if (dryRun) {
  console.log(JSON.stringify({ repo, body }, null, 2));
  process.exit(0);
}

const response = await fetch(`https://api.github.com/repos/${repo}/branches/main/protection`, {
  method: "PUT",
  headers: {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "Content-Type": "application/json",
  },
  body: JSON.stringify(body),
});
const text = await response.text();
console.log(`PUT protection -> ${response.status}`);
if (!response.ok) {
  console.log(text.slice(0, 400));
  process.exit(1);
}

const read = await fetch(`https://api.github.com/repos/${repo}/branches/main/protection`, {
  headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json" },
});
const current = await read.json();
console.log(
  JSON.stringify(
    {
      required_status_checks: current?.required_status_checks?.contexts || null,
      required_approving_review_count: current?.required_pull_request_reviews?.required_approving_review_count ?? null,
      require_code_owner_reviews: current?.required_pull_request_reviews?.require_code_owner_reviews ?? null,
      enforce_admins: current?.enforce_admins?.enabled ?? null,
    },
    null,
    2,
  ),
);
