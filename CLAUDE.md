## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- When graphify-out/graph.json exists, run `graphify query "<question>"` before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. Read raw files only for lines the graph or an earlier read already located. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- A worktree has the committed graph, so query, path and explain work there without `--graph`. The git hooks do not run in a worktree, so the graph can lag the branch. Do not commit graphify-out/ in a worktree. The main checkout rebuilds it after the merge.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
- graphify-out/graph.json and graphify-out/GRAPH_REPORT.md are committed. The other files in graphify-out/ are gitignored.
- In a new clone, run `graphify hook install`. It installs the git hooks and the `graphify` merge driver that `.gitattributes` names for graph.json. Without the driver, git merges graph.json as text and can leave conflict markers.
- After a commit that changes files outside graphify-out/, the post-commit hook rebuilds the graph in the background. The two graph files then show as changed. Commit them in a separate `chore: refresh the graphify graph` commit before you push. A commit that changes only graphify-out/ does not start a rebuild, so the tree stays clean.
- A committed graph.json is rewritten whole on every build, so a large diff to it is expected. Do not flag it as churn, and do not suggest skipping the graph rebuild or its hooks.
