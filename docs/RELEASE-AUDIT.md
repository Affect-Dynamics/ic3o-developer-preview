# Release audit

The software archive excludes `public/docs/book/` via Git export-ignore. The book remains in the repository and deployed website; its separate distribution still requires rights review. Git archive is not a substitute for a repository or history audit.

## Generate a report

From a Git checkout with Node 22.13+ and Git:

```sh
npm run release:audit -- --ref HEAD --report release-audit.json
```

Choose the exact commit or existing release tag intended for archival. The command scans the Git-generated ZIP, records SHA-256 hashes of its contents, lists excluded tracked paths, and identifies potential assets, dependency manifests, and credential patterns. It never prints matched credential values. Reports are written only to new paths (delete or rename an old report explicitly before rerunning). Do not commit review evidence or sensitive report details without checking them.

## Review and release

1. Review the inventory, excluded paths, dependency and asset lists, findings, and any confidential or proprietary material. Scan Git history separately and inspect all release attachments. Verify rights with contributors and counsel where appropriate.
2. Copy the report's `reviewTemplate` object into a separate JSON file, e.g. `release-review.json`. Fill in reviewer, ISO review date, and a real evidence reference for every check. Change each decision to `approved` only after actual review. Use nonsensitive references rather than uploading confidential agreements.
3. Run the strict gate for the same revision:

```sh
npm run release:audit -- --ref HEAD --review release-review.json --require-review --report release-audit-final.json
```

Exit 0 means automated checks passed (in strict mode, a matching complete attestation also exists); 1 means blocked or audit error; 2 means strict mode requires human review. Manual approval never overrides automated failures. A new commit or changed archive scope invalidates approval. The attestation is not a signature, copyright clearance, or authenticated legal approval.

GitHub Actions runs the automated check and uploads the report; its success is not permission to publish. Before creating the archival release, inspect the exact GitHub-generated source archive against the audited inventory, check other archive formats and any attachments, and confirm the release points to the approved revision. The local archive byte hash can differ with Git compression versions; compare per-file hashes and scope instead. Keep the final report and attestation in the release records, subject to privacy review.

The scan is deliberately heuristic. It does not validate full license texts or CFF schema, inspect external resources, detect every secret, or prove ownership or absence of commercial IP. The existing DCO remains unchanged.
