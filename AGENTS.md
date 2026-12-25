# Local Project Rules

Follow these rules for all work in this repository.

## 1. Regular Commits
- Commit changes regularly during development.
- Commit at the latest after completing each milestone.
- Use Conventional Commits (`feat:`, `fix:`, `refactor:`, `test:`, `docs:`, `chore:`) with no AI attribution or `Co-Authored-By:` trailers.

## 2. Milestone Performance Analysis and Optimization
- Treat performance as a primary requirement.
- Before finalizing a milestone, profile and analyze performance, then optimize bottlenecks.
- Write performance tests or benchmarks to measure and verify performance.
- Do not commit ad-hoc performance tests; discard them after analysis and optimization.
- Keep and commit only performance tests that guard important, recurring performance bottlenecks.

## 3. Milestone Review-Fix Loop
- When a milestone is complete, start a review agent to review the milestone work.
- Start a separate agent to take the review and fix all major or necessary findings.
- Repeat the review-fix loop until only minor findings remain.
- Do not start the next milestone until the review-fix loop ends with no major issues remaining.

## 4. Test-First Development (TDD)
- Not every change requires tests, but whenever tests are written, follow TDD.
- Write tests before implementing new functionality or modifying existing behavior; do not write functional tests after completing the implementation.
- This rule applies to feature and regression tests; milestone performance benchmarks follow Rule 2.

## 5. Milestone Push and CI Verification
- After completing each milestone, push the changes to trigger CI.
- Watch the CI run until it completes.
- If CI fails, fix the issues, push the fix, and watch CI again until it passes.
- Do not start the next milestone until CI is green.

## 6. Parallel work with AI agents
- When starting a task, multiple agents are allowed to work on it in parallel. Keep track of each agent's progress and ensure that no agent makes redundant work.
- Divide the task into smaller, independent subtasks. Assign tasks to agents and keep track of their progress.
- This may include multiple review agents working in parallel.
- If possible, the tasks should be independent and not depend on each other. Overlap of any sort is to be reduced, preferably to zero to avoid redundant work and one agent overwriting another agent's work.
- Do not start the next milestone until all agents have completed their work and all milestones are complete.

## 7. Releases
- Release with an annotated tag `vX.Y.Z-alpha` on a commit with green CI. The tag starts the deploy workflow. The deploy fails if the tagged commit is not on `main`.
- Before you push the tag, set the same version without the `v` in every package: `package.json`, `packages/*/package.json`, `package-lock.json`, `packages/sim-wasm/Cargo.toml`, and `packages/sim-wasm/Cargo.lock`.
- Use `npm version <version> --workspaces --include-workspace-root --no-git-tag-version` for the npm packages.
- Commit the version change with `chore:` and push it before the tag.
