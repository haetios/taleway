#!/usr/bin/env node
// Garde-fou du code-reviewer (ADR 0035) : hook PreToolUse sur Bash, déclaré dans
// .claude/agents/code-reviewer.md. Le reviewer garde son terminal pour lire le diff et
// relancer un test en doute, mais toute commande qui écrit un fichier, touche à git
// ou pilote les services est refusée (exit 2 + raison sur stderr, renvoyée à l'agent).
// Liste noire volontairement large : un faux positif se contourne en reformulant
// (ex. `grep -F 'a>b'`), une écriture passée inaperçue ne se rattrape pas.
// Vérification manuelle : `node .claude/hooks/reviewer-bash-guard.test.mjs`.

// Début d'une commande : début de ligne, après ; & | ( ` $( ou -c ' (bash -c '…'),
// suivi d'éventuels préfixes (sudo, env, timeout N, xargs, npx, nohup).
const START = String.raw`(?:^|[;&|(\x60]|\$\(|-c\s+['"])\s*(?:(?:sudo|env|nohup|npx|xargs(?:\s+-\S+)*|timeout(?:\s+-\S+)*\s+\S+)\s+)*`;
const cmd = (names) => new RegExp(`${START}(?:${names})(?=\\s|$|[;&|)'"])`);

const BLOCKED = [
  // git qui modifie le dépôt, l'index, l'arbre de travail ou la config
  [/\bgit\s+(?:-C\s+\S+\s+)?(?:add|commit|stash|reset|checkout|restore|switch|clean|rm|mv|push|pull|fetch|merge|rebase|cherry-pick|revert|apply|am|tag|branch|worktree|config|init|gc|prune|update-index|update-ref)\b/, "git en écriture"],
  // écriture ou suppression de fichiers
  [cmd("rm|rmdir|mv|cp|tee|touch|truncate|mkdir|ln|chmod|chown|dd|install|unlink|shred|patch"), "écriture/suppression de fichier"],
  [/\bfind\b[^;&|]*\s-(?:delete|exec|execdir|ok|fprint\S*)\b/, "find qui modifie ou exécute"],
  [/\bsed\b[^|;&]*\s-[a-zA-Z]*i/, "sed -i"],
  [/\bperl\b[^|;&]*\s-[a-zA-Z]*i/, "perl -i"],
  [cmd("node|python3?|tsx|deno|bun|ruby"), "interpréteur (écriture possible)"],
  // redirection vers un fichier (autorisé : >&N, >/dev/null)
  [/(?:^|[^>&<0-9])\d?>{1,2}(?!\s*(?:&|\/dev\/null))/, "redirection vers un fichier"],
  [/&>{1,2}(?!\s*\/dev\/null)/, "redirection vers un fichier"],
  // curl : seulement des lectures (GET/HEAD) sans fichier écrit
  [/\bcurl\b[^|;&]*\s(?:-o|-O|--output|--remote-name\S*)(?=\s|$)/, "curl qui écrit un fichier"],
  [/\bcurl\b[^|;&]*\s(?:-X\s*(?!GET|HEAD)\S+|--request\s+(?!GET|HEAD)\S+|-d|--data\S*|-F|--form\S*|-T|--upload-file)(?=\s|$)/, "curl qui modifie l'état du serveur"],
  // services, build, dépendances, base
  [/\bpnpm\s+(?:-\S+\s+)*(?:dev|dev:fresh|build|start|db:start|db:stop|db:reset|db:gen|db:push|db:migrate|redis:up|redis:stop|test:prod|test:watch|test:e2e:ui|icons:gen|install|i|add|remove|rm|update|up|exec|dlx|run\s+(?!test\b|test:e2e\b|lint\b|db:clean\b)\S+)(?=\s|$)/, "pnpm qui pilote un service, un build ou les dépendances"],
  [cmd("npm|yarn|supabase|drizzle-kit|docker|psql|redis-cli|next"), "accès direct au build, à la base ou aux services"],
  [cmd("kill|pkill|killall|systemctl|service"), "arrêt de processus"],
];

/** Raison du refus, ou null si la commande est autorisée. */
export function blockReason(command) {
  for (const [pattern, reason] of BLOCKED) if (pattern.test(command)) return reason;
  return null;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  let input = "";
  process.stdin.setEncoding("utf8");
  process.stdin.on("data", (chunk) => (input += chunk));
  process.stdin.on("end", () => {
    let command;
    try {
      command = JSON.parse(input)?.tool_input?.command ?? "";
    } catch {
      process.stderr.write("Garde-fou reviewer : entrée du hook illisible, commande refusée par prudence.\n");
      process.exit(2);
    }
    const reason = blockReason(command);
    if (reason) {
      process.stderr.write(
        `Refusé (${reason}) : le code-reviewer est en lecture seule (ADR 0035). ` +
          "Autorisé : lire (git diff/status/log/show, cat, grep, ls…), npx tsc, pnpm -s lint, " +
          "pnpm test / test:e2e ciblés, pnpm db:clean, curl en GET. " +
          "Faux positif ? Reformule la commande ; sinon signale le besoin au lead dev.\n",
      );
      process.exit(2);
    }
    process.exit(0);
  });
}
