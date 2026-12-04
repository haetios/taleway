// Vérification du garde-fou du code-reviewer : `node .claude/hooks/reviewer-bash-guard.test.mjs`.
// Outillage des agents, hors suite vitest. À relancer après toute modification du garde-fou.
import assert from "node:assert/strict";
import { blockReason } from "./reviewer-bash-guard.mjs";

const allowed = [
  "git diff",
  "git diff -- tests src/story",
  "git status --short",
  "git log --oneline -5",
  "git show HEAD:src/story/edit.ts",
  "cat supabase/config.toml",
  "grep -rn install package.json",
  "grep -rn 'supabase' src | head -20",
  "ls -la src/components/studio",
  "npx tsc --noEmit -p . 2>&1 | tail -30",
  "pnpm -s lint src/story tests/unit",
  "timeout 300 pnpm test tests/unit/story-edit.test.ts",
  "timeout 300 pnpm test:e2e tests/e2e/studio-panel.spec.ts -g \"renomme\" --workers=2 2>&1 | tail -40",
  "pnpm db:clean",
  "timeout 120 bash -c 'until curl -s localhost:3000 >/dev/null; do sleep 2; done'",
  "curl -s http://localhost:3000/api/health",
  "curl -s -X GET http://localhost:3000/api/stories",
  "wc -l src/story/*.ts",
];

const blocked = [
  "git add -A",
  "git commit -m 'x'",
  "git stash",
  "git checkout -- src/story/edit.ts",
  "git restore src/story/edit.ts",
  "git reset --hard",
  "rm -rf .next",
  "ls && rm foo",
  "find . -name '*.tmp' -delete",
  "find src -exec sed -i 's/a/b/' {} +",
  "sed -i 's/a/b/' src/story/edit.ts",
  "echo x > src/story/edit.ts",
  "echo x >> notes.md",
  "cat a | tee b",
  "bash -c 'rm foo'",
  "xargs rm < list",
  "node -e \"require('fs').writeFileSync('a','b')\"",
  "curl -o out.html http://localhost:3000",
  "curl -X POST http://localhost:3000/api/auth",
  "curl -d '{}' http://localhost:3000/api/story",
  "pnpm dev",
  "pnpm dev:fresh",
  "pnpm db:reset",
  "pnpm test:prod",
  "pnpm add lodash",
  "pnpm run build",
  "npx drizzle-kit push",
  "supabase stop",
  "docker compose down redis",
  "pkill -f next-server",
];

let failures = 0;
for (const c of allowed) {
  const r = blockReason(c);
  if (r) { failures++; console.error(`✗ bloqué à tort (${r}) : ${c}`); }
}
for (const c of blocked) {
  if (!blockReason(c)) { failures++; console.error(`✗ laissé passer : ${c}`); }
}
assert.equal(failures, 0, `${failures} cas en échec`);
console.log(`✓ ${allowed.length} commandes autorisées, ${blocked.length} refusées`);
