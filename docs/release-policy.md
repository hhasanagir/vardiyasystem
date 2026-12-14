# Release Policy

Source of truth for how VardiyaOS turns a merged change into a published version.
The implementation lives in `.github/workflows/deploy.yml`; this document explains the
contract that workflow enforces.

## Principles

1. **Merging is not releasing.** A merge to `main` validates the tree and stops there.
   It does not publish an image and it does not create a GitHub Release.
2. **A release is an explicit act.** Either a `v<version>` tag is pushed, or a maintainer
   dispatches the pipeline with `release: true`.
3. **One version number.** The product version is `backend/package.json` → `version`
   (currently `1.0.0`). The frontend is a private app package and stays at `0.0.0`.
   `CHANGELOG.md` documents the same version.
4. **Nothing ships untested.** Every release path runs the same validation chain, and the
   commit being released must be an ancestor of `origin/main`.

## Triggers

| Event                                                 | Validation chain             | GHCR push | GitHub Release |
| ----------------------------------------------------- | ---------------------------- | --------- | -------------- |
| `push` to `main`                                      | yes                          | no        | no             |
| `push` of a `v*.*.*` tag                              | yes                          | yes       | yes            |
| `workflow_dispatch` (`release: false`, default)       | yes                          | no        | no             |
| `workflow_dispatch` on `main` (`release: true`)       | yes                          | yes       | yes            |
| `workflow_dispatch` on any other ref, `release: true` | fails at the guard           | no        | no             |
| `workflow_dispatch` (`dry_run: true`)                 | yes (exits before any write) | no        | no             |

The validation chain is: lint + typecheck + build (both workspaces), unit tests against a
real Postgres/Redis, `audit-ci --critical` + gitleaks, and the manifest render gate
(`scripts/release-dry-run.sh --ci`). Publishing additionally runs the full production
compose stack, the edge-routing probe, and the backup/restore round trip before the
release is created.

## Cutting a release

1. Move the `CHANGELOG.md` entries from `Unreleased` into the version being cut.
2. Bump `backend/package.json` → `version` in a PR (this is the only version source).
3. Merge the PR after the 14 required checks are green (the advisory coverage job is
   expected to be red; it is not a gate).
4. Tag the merge commit and push the tag:

   ```bash
   git checkout main && git pull --ff-only
   git tag -a v1.1.0 -m "v1.1.0"
   git push origin v1.1.0
   ```

5. The tag push runs the pipeline, publishes
   `ghcr.io/<owner>/<repo>/{backend,frontend}` with `1.1.0`, full-SHA and `latest`
   tags, and creates the GitHub Release `Release v1.1.0`.

If the pipeline fails after the tag was pushed, fix forward with a new tag. Deleting and
re-pushing a tag is allowed only before the release is created; the image tags are
immutable per commit, so a re-run never overwrites another commit's image.

A manual dispatch is the fallback when the tag cannot be pushed from a workstation. It
must be dispatched from `main`. The `Release Guard` job rejects any release request whose
commit is not an ancestor of `main` (a tag on an unmerged commit fails the same way), and
the publish jobs are additionally gated on `github.ref == 'refs/heads/main'`, so a branch
dispatch fails before anything is built or written to the registry. It produces the
non-moving tag `v<version>-<short sha>`; the deployment chain addresses images by full
SHA, so the two paths are interchangeable for a cluster rollout.

## Pull request labels

Release notes are grouped by label. Every PR gets exactly one type label and any number
of scope labels:

| Type label                          | Category in the release notes |
| ----------------------------------- | ----------------------------- |
| `feature`, `enhancement`            | 🚀 Features                   |
| `bug`, `fix`                        | 🐛 Bug Fixes                  |
| `chore`, `dependencies`, `refactor` | 🛠️ Maintenance                |
| `documentation`                     | 📖 Documentation              |
| `security`                          | 🔒 Security                   |

Scope labels (`frontend`, `backend`, `ci`, `docker`, `infra`, `e2e`) help triage but do
not change the category. Dependabot applies `dependencies` plus its scope label
automatically from `.github/dependabot.yml`.

## Dependency updates

- Patch and minor updates are batched per workspace and merged through the normal PR gate.
- Packages that must move as a coherent family — OpenTelemetry, Angular, NestJS, Prisma,
  PrimeNG, Capacitor and the test tooling — are grouped in `.github/dependabot.yml` so a
  partial bump cannot land on its own. The lockfile diff is reviewed as one slice.
- Major updates are not merged on green tests alone. They need a short migration note in
  the PR (breaking changes read, affected call sites listed) and are scheduled as their own
  slice.
- Docker base-image majors follow the Node LTS line used by CI (`NODE_VERSION` in the
  workflows). Jumping LTS lines is a deliberate change, not a routine Dependabot merge.
