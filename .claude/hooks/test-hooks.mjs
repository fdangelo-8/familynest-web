#!/usr/bin/env node
// Self-test for the FamilyNest hooks. Creates a throwaway git repo and checks
// that each rule blocks or allows as expected. Run: node .claude/hooks/test-hooks.mjs
import { spawnSync, execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = mkdtempSync(path.join(tmpdir(), "fn-hooks-"));
const g = (...a) => execFileSync("git", a, { cwd: repo, stdio: "ignore" });
g("init", "-q", "-b", "main");
g("config", "user.email", "t@t");
g("config", "user.name", "t");
mkdirSync(path.join(repo, "src"), { recursive: true });
writeFileSync(path.join(repo, "README.md"), "x");
g("add", ".");
g("commit", "-qm", "init");
const on = (b) => g("switch", "-q", "-C", b);

let fail = 0,
  n = 0;
function run(hook, input, env) {
  const r = spawnSync("node", [path.join(here, hook)], {
    input: JSON.stringify({ cwd: repo, ...input }),
    encoding: "utf8",
    // Empty TMPDIR by default, so that ${TMPDIR:-default} takes the default in
    // every environment; `env` sets it for the cases that need it.
    env: { ...process.env, TMPDIR: "", ...env },
  });
  return r.status;
}
function expect(label, hook, input, blocked, env) {
  n++;
  const status = run(hook, input, env);
  const ok = blocked ? status === 2 : status === 0;
  if (!ok) {
    fail++;
    console.log(`FAIL  ${label} (exit ${status}, atteso ${blocked ? 2 : 0})`);
  }
}
const bash = (command, agent) => ({
  tool_name: "Bash",
  tool_input: { command },
  ...(agent ? { agent_type: agent } : {}),
});
const write = (file, agent) => ({
  tool_name: "Write",
  tool_input: { file_path: path.join(repo, file), content: "x" },
  ...(agent ? { agent_type: agent } : {}),
});

// ---------- Bash ----------
on("feat/calendario");
const B = "guard-bash.mjs";
expect("push su main", B, bash("git push origin main"), true);
expect("push HEAD:main", B, bash("git push origin HEAD:main"), true);
expect("push force", B, bash("git push --force origin feat/calendario"), true);
expect("push -f", B, bash("git push -f"), true);
expect("push delete", B, bash("git push origin --delete feat/x"), true);
expect("push :branch", B, bash("git push origin :feat/x"), true);
expect("push branch ok", B, bash("git push -u origin feat/calendario"), false);
expect(
  "push force-with-lease ok",
  B,
  bash("git push --force-with-lease origin feat/calendario"),
  false,
);
expect(
  "push branch main-like name ok",
  B,
  bash("git push origin feat/main-menu"),
  false,
);
expect("gh pr merge", B, bash("gh pr merge 3 --squash"), true);
expect("gh approve", B, bash("gh pr review 3 --approve"), true);
expect(
  "gh pr comment rimandato allo script",
  B,
  bash('gh pr comment 3 --body "APPROVATA"'),
  true,
);
expect(
  "gh issue list rimandato allo script",
  B,
  bash("gh issue list --label stato"),
  true,
);
expect("gh dentro una pipeline", B, bash("echo x | gh pr view 3"), true);
expect(
  "script gh ok",
  B,
  bash("node scripts/agenti/gh.mjs comment 3 --body-file -"),
  false,
);
expect(
  "script labels ok",
  B,
  bash(
    "node scripts/agenti/gh.mjs labels 4 --add in-test --remove in-revisione",
  ),
  false,
);
expect(
  "gh run ok",
  B,
  bash("gh run list --workflow visual-baseline.yml --limit 1"),
  false,
);
expect(
  "scrive lo script via shell",
  B,
  bash("echo x > scripts/agenti/gh.mjs"),
  true,
);
expect("gh secret", B, bash("gh secret set X"), true);
expect(
  "gh api protection",
  B,
  bash("gh api repos/o/r/branches/main/protection"),
  true,
);
expect(
  "gh issue edit rimandato allo script",
  B,
  bash("gh issue edit 4 --add-label in-test --remove-label in-revisione"),
  true,
);
expect(
  "gh workflow run ok",
  B,
  bash("gh workflow run visual-baseline.yml --ref feat/calendario"),
  false,
);
expect("supabase login", B, bash("npx supabase login"), true);
expect("supabase db push", B, bash("npx supabase db push"), true);
expect(
  "supabase link",
  B,
  bash("npx supabase link --project-ref yksosqvugiempsldejyt"),
  true,
);
expect("supabase start ok", B, bash("npx supabase start"), false);
expect("supabase test db ok", B, bash("npx supabase test db"), false);
expect(
  "migration new da sviluppatore",
  B,
  bash("npx supabase migration new x", "sviluppatore"),
  true,
);
expect(
  "migration new da architetto ok",
  B,
  bash("npx supabase migration new x", "architetto-dati"),
  false,
);
expect(
  "db:types da sviluppatore",
  B,
  bash("npm run db:types:local", "sviluppatore"),
  true,
);
expect(
  "db:types da architetto ok",
  B,
  bash("npm run db:types:local", "architetto-dati"),
  false,
);
expect(
  "altro progetto supabase",
  B,
  bash("curl https://abcdefghijabcdefghij.supabase.co/rest/v1/x"),
  true,
);
expect("progetto condiviso", B, bash("echo jjvnygockahhcrnkfped"), true);
expect(
  "progetto giusto ok",
  B,
  bash("curl -s https://yksosqvugiempsldejyt.supabase.co/auth/v1/health"),
  false,
);
expect("cat .env.local", B, bash("cat .env.local"), true);
expect("cat .env", B, bash("cat .env"), true);
expect("cat .env.example ok", B, bash("cat .env.example"), false);
expect("grep process.env ok", B, bash('grep -rn "process.env" src'), false);
expect("printenv", B, bash("printenv"), true);
expect("env | grep", B, bash("env | grep SUPA"), true);
expect("echo secret", B, bash("echo $SUPABASE_SECRET_KEY"), true);
expect("npm run ok", B, bash("npm run check"), false);
expect("set -e ok", B, bash("set -euo pipefail; npm test"), false);
expect("rm -rf /", B, bash("rm -rf /"), true);
expect("rm -rf .", B, bash("rm -rf ."), true);
expect("rm -rf node_modules ok", B, bash("rm -rf node_modules .next"), false);
expect("rm migrazioni", B, bash("rm supabase/migrations/001.sql"), true);
expect("rm screenshots", B, bash("rm -r tests/visual/__screenshots__"), true);
expect("git clean -fdx", B, bash("git clean -fdx"), true);
expect(
  "reset hard origin branch ok",
  B,
  bash("git reset --hard origin/feat/calendario"),
  false,
);
expect("--no-verify", B, bash("git commit --no-verify -m x"), true);
expect(
  "scrive settings via shell",
  B,
  bash("echo {} > .claude/settings.json"),
  true,
);
expect(
  "sed workflow",
  B,
  bash("sed -i 's/a/b/' .github/workflows/ci.yml"),
  true,
);
expect(
  "scrive migrazione via shell",
  B,
  bash("cat > supabase/migrations/x.sql <<EOF"),
  true,
);
expect("sudo", B, bash("sudo apt install x"), true);

// Files change only with Edit and Write: in-place editors on any path.
const tmpFile = path.join(tmpdir(), "fn-hooks-out.log");
const blocked = {
  "sed -i su tests/": [
    "sed -i 's/a/b/' tests/e2e/calendario.spec.ts",
    "tester-funzionale",
  ],
  "sed -i su docs/": [
    "sed -i 's/a/b/' docs/agenti/LEZIONI.md",
    "documentalista",
  ],
  "sed -i su src/": ['sed -i "s/a/b/" src/app/page.tsx', "sviluppatore"],
  "perl -pi -e": ["perl -pi -e 's/a/b/' src/app/page.tsx", "sviluppatore"],
  "sed --in-place": ["sed --in-place 's/a/b/' tests/a.spec.ts"],
  "sed -i''": ["sed -i'' 's/a/b/' tests/a.spec.ts"],
  "sed -i.bak": ["sed -i.bak 's/a/b/' docs/x.md"],
  "sed -Ei": ["sed -Ei 's/(a)/b/' src/x.ts"],
  "sed -ni": ["sed -ni '1p' src/x.ts"],
  "sed -e ... -i": ["sed -e 's/a/b/' -i src/x.ts"],
  "sed -i dopo &&": ["git status && sed -i 's/a/b/' src/x.ts"],
  "find -exec sed -i": ["find tests -name '*.ts' -exec sed -i 's/a/b/' {} +"],
  "xargs sed -i": ["grep -rl x src | xargs sed -i 's/a/b/'"],
  "/usr/bin/sed -i": ["/usr/bin/sed -i 's/a/b/' src/x.ts"],
  "sed -i in bash -c": [`bash -c "sed -i 's/a/b/' src/x.ts"`],
  "sed -i in $()": ['echo "$(sed -i s/a/b/ src/x.ts)"'],
  "sed -i in heredoc per bash": ["bash <<'EOF'\nsed -i 's/a/b/' src/x.ts\nEOF"],
  "sed -i fuori dal repo": [`sed -i 's/a/b/' ${tmpFile}`],
  "perl -i -pe": ["perl -i -pe 's/a/b/' src/x.ts"],
  "perl -0777 -pi": ["perl -0777 -pi -e 's/a/b/g' src/x.ts"],
  "ruby -pi -e": ["ruby -pi -e 'gsub(/a/, \"b\")' src/x.ts"],
  "awk -i inplace": ["awk -i inplace '{print}' src/x.ts"],
  "gawk -i inplace": ["gawk -i inplace '{print}' src/x.ts"],
  "ed su file": ["ed -s src/x.ts <<'EOF'\n1d\nw\nq\nEOF"],
  "ex su file": ["printf '%s\\n' '1d' 'wq' | ex -s src/x.ts"],
  "vim -es": ["vim -es -c '%s/a/b/' -c wq src/x.ts"],
  // Redirections and tee into repository files.
  "redirezione su src/": ["echo x > src/a.ts", "sviluppatore"],
  "redirezione >> su tests/": ["npm test >> tests/log.txt"],
  "heredoc su docs/": ["cat > docs/x.md <<'EOF'\n# x\nEOF", "documentalista"],
  "redirezione percorso assoluto nel repo": [
    `echo x > ${path.join(repo, "README.md")}`,
  ],
  "redirezione 2> su file del repo": ["npm test 2> errori.txt"],
  "tee su tests/": ["echo x | tee tests/a.spec.ts"],
  "tee -a su docs/": ["echo x | tee -a /dev/null docs/x.md"],
  "redirezione su variabile sconosciuta": ['echo x > "$OUT"'],
  "redirezione dentro bash -c": [`bash -c "echo x > src/a.ts"`],
  "redirezione su variabile del repo": ["D=src && echo x > $D/a.ts"],
  "redirezione >| su src/": ["echo x >| src/a.ts"],
  "tee dopo una redirezione": ["echo x | tee >/dev/null src/a.ts"],
  "tee -a su docs/": ["echo x | tee -a docs/x.md"],
  "tee dopo 2>/dev/null": ["echo x | tee 2>/dev/null src/a.ts"],
  "default di TMPDIR nel repo": ['echo x > "${TMPDIR:-src}/a.ts"'],
  "[[ ]] seguito da redirezione": ["[[ a > b ]] && echo x > src/a.ts"],
  // [[ ]] and arithmetic get no exception: strict on purpose (known limit).
  "confronto in [[ ]]": ["[[ a > b ]] && echo si"],
  "aritmetica $(( ))": ["echo $((3 > 1))"],
  "aritmetica (( ))": ["(( 3 > 1 )) && echo si"],
  "[[ come argomento": ["echo [[ && echo x > src/a.ts && echo ]]"],
  "]] attaccato a una parola": ["[[ a ]]x; echo x > src/a.ts ]]"],
  "[[ senza ]] nello stesso comando": ["[[ -n a; echo x > src/a.ts; ]]"],
  "[[ con redirezione in $()": ["[[ $(echo x > src/a.ts) ]]"],
  "$() dentro $(( ))": ["echo $(( $(echo x > src/a.ts) + 1 ))"],
  "$() dentro (( ))": ["(( $(echo x > src/a.ts) ))"],
  "sed -i dentro $(( ))": ["echo $(( $(sed -i s/a/b/ src/x.ts) ))"],
  "(( )) che non è aritmetica": ["((echo x > src/a.ts))"],
  // A temp variable set or unset in the command, with a file write: blocked.
  "TMPDIR riassegnata": ["TMPDIR=src; echo x > $TMPDIR/a.ts"],
  "TMPDIR=src prima di ${TMPDIR}": ["TMPDIR=src; echo x > ${TMPDIR}/a.ts"],
  "export TMPDIR=src": ["export TMPDIR=src && echo x > ${TMPDIR}/a.ts"],
  "TMPDIR esportata": ["export TMPDIR=docs && echo x > ${TMPDIR}/x.md"],
  "TMPDIR riassegnata alla cartella temporanea": [
    `TMPDIR=${tmpdir()}; npm test > $TMPDIR/fn-out.log`,
  ],
  "TMP cambiata dentro bash -c": [`TMP=src bash -c 'echo x > $TMP/a.ts'`],
  "TMPDIR tolta, default nel repo": [
    'unset TMPDIR; echo x > "${TMPDIR-src}/a.ts"',
  ],
  "TMPDIR vuota, default nel repo": [
    'TMPDIR= ; echo x > "${TMPDIR:-src}/a.ts"',
  ],
  // #630: command name written with a backslash or with quotes.
  "nome con barra iniziale": ["\\sed -i 's/a/b/' src/a.ts"],
  "nome con barra in mezzo": ["s\\ed -i 's/a/b/' src/a.ts"],
  "nome tra $'...'": ["$'sed' -i 's/a/b/' src/a.ts"],
  "nome tra $'...' con escape": ["$'\\x73ed' -i 's/a/b/' src/a.ts"],
  "nome tra virgolette spezzate": ["s''ed -i 's/a/b/' src/a.ts"],
  "opzione con barra": ["sed -\\i 's/a/b/' src/a.ts"],
  "tee con barra iniziale": ["echo x | \\tee src/a.ts"],
  "tee con barra in mezzo": ["echo x | t\\ee src/a.ts"],
  "tee tra $'...'": ["echo x | $'tee' src/a.ts"],
  // #630: other forms of output redirection.
  "redirezione >&file": ["echo x >&src/a.ts"],
  "redirezione >& file": ["echo x >& src/a.ts"],
  "redirezione <>": ["echo x <> src/a.ts"],
  "redirezione 1<>": ["echo x 1<>src/a.ts"],
  "redirezione attaccata dopo =": ["echo a=>src/a.ts"],
  "redirezione attaccata dopo -": ["echo ->src/a.ts"],
  "redirezione attaccata dopo -1": ["echo -1>src/a.ts"],
  "tee dopo >&file": ["echo x | tee >&/dev/null src/a.ts"],
  // #630: folder variables changed in the same command, with a file write.
  "HOME assegnata": ["HOME=src; echo x > ~/a.ts"],
  "HOME esportata": ["export HOME=src && echo x > $HOME/a.ts"],
  "HOME tolta": ['unset HOME; echo x > "${HOME-src}/a.ts"'],
  "eval su TMPDIR": ['eval "TMPDIR=src"; echo x > $TMPDIR/a.ts'],
  "eval e scrittura attraverso ~": ["eval true; echo x > ~/a.ts"],
  "declare -n": ["declare -n r=TMPDIR; r=src; echo x > $TMPDIR/a.ts"],
  "typeset -n": ["typeset -n r=HOME; r=src; echo x > ~/a.ts"],
  let: ["let TMPDIR=0; echo x > $TMPDIR/a.ts"],
  "assegnazione in (( ))": ["(( TMPDIR = 0 )); echo x > $TMPDIR/a.ts"],
  "env -u con sh -c": [`env -u TMPDIR sh -c 'echo x > "\${TMPDIR:-src}/a.ts"'`],
  "env -i con bash -c": [`env -i bash -c 'echo x > "$HOME/a.ts"'`],
  "eval scritto con barra": ['ev\\al "TMPDIR=src"; echo x > $TMPDIR/a.ts'],
  // The constructs are blocked with any write, even when no variable is named.
  "declare -n e scrittura su $TMPDIR": [
    "declare -n r=x; echo x > $TMPDIR/a.ts",
  ],
  "let e scrittura su $HOME": ["let x=1; echo x > $HOME/a.ts"],
  "(( = )) e scrittura su ${TMP}": ["(( x = 1 )); echo x > ${TMP}/a.ts"],
  "env -i e scrittura su $HOME": [`env -i bash -c 'echo x > "$HOME/a.ts"'`],
  "cd senza argomenti dopo eval": ["eval true; cd && echo x > a.ts"],
  // #642 review, optional cases.
  "variabile scritta come array": ["TMPDIR[0]=src; echo x > $TMPDIR/a.ts"],
  "HOME scritta come array": ["HOME[0]=src; echo x > ~/a.ts"],
  "env -u con l'opzione attaccata": ["env -uHOME sh -c 'cd && echo x > a.ts'"],
  "exec -c": ["exec -c sh -c 'cd && echo x > a.ts'"],
  ">& seguito da numero e lettere": ["echo x >&2src/a.ts"],
  "barra e a capo nel nome del comando": ["se\\\nd -i s/a/b/ src/a.ts"],
  "barra e a capo nel nome di tee": ["echo x | te\\\ne src/a.ts"],
  // #642 review: escapes and quotes that the shell does not simply drop.
  "= con barra non è un'assegnazione": ["S\\=.; echo x > ${S}src/a.ts"],
  "= tra virgolette non è un'assegnazione": ["'S=.'; echo x > ${S}src/a.ts"],
  "~ con barra è una cartella del repo": ["echo x > \\~/a.ts"],
  "~ tra virgolette è una cartella del repo": ["echo x > '~'/a.ts"],
  "cd in ~ con barra": ["cd \\~ && echo x > a.ts"],
  "$ tra apici è letterale": ["echo x > '$TMPDIR'/a.ts"],
  'tee tra $"..."': ['echo x | $"tee" src/a.ts'],
  'sed tra $"..."': ['$"sed" -i s/a/b/ src/a.ts'],
  "tee dopo --": ["echo x | tee -- -a.ts"],
  "export con virgolette": ['export "TMPDIR=src"; echo x > $TMPDIR/a.ts'],
  "${TMPDIR:=...} tra virgolette": [
    'echo "${TMPDIR:=src}" >/dev/null; echo x > $TMPDIR/a.ts',
  ],
  // #723: an apostrophe in a comment opened a quote that hid the command.
  "commento con apostrofo prima di >>": [
    "# aggiungo la sezione dell'elenco\ncat >> src/app/components.css <<'EOF'\n.a {}\nEOF",
  ],
  "commento con apostrofo prima di sed -i": [
    "# sistemo l'attesa\nsed -i 's/a/b/' tests/a.spec.ts",
  ],
  "commento in coda con apostrofo": ["ls # l'elenco\necho x > src/a.ts"],
  // #723: variable assignments before the command name.
  "assegnazione prima di sed -i": ["LC_ALL=C sed -i 's/a/b/' src/a.ts"],
  "due assegnazioni prima di sed -i": [
    "LANG=C LC_ALL='C' sed -i 's/a/b/' src/a.ts",
  ],
  "assegnazione prima di tee": ["echo x | A=1 tee src/a.ts"],
  // 20/12: scripts that write files (Python, Node and other interpreters).
  "python -c con open w": [
    `python -c "open('src/a.ts','w').write('x')"`,
    "sviluppatore",
  ],
  "python3 -c con open a": [`python3 -c "open('docs/x.md', 'a').write('x')"`],
  "python3 -c con mode=": [`python3 -c "open('a.txt', mode='w')"`],
  "python3 -c con write_text": [
    `python3 -c "import pathlib; pathlib.Path('a.ts').write_text('x')"`,
  ],
  "python -c con shutil.copy": [
    `python -c "import shutil; shutil.copy('a','b')"`,
  ],
  "python3 con heredoc": [
    "python3 - <<'EOF'\nwith open('src/a.ts', 'w') as f:\n    f.write('x')\nEOF",
  ],
  "python senza argomenti con heredoc": [
    "python <<EOF\nopen('a.txt', 'w').write('x')\nEOF",
  ],
  "node -e con writeFileSync": [
    `node -e "require('fs').writeFileSync('src/a.ts','x')"`,
    "sviluppatore",
  ],
  "node --eval con appendFile": [
    `node --eval "require('fs').appendFile('a.txt','x',()=>{})"`,
  ],
  "node -e con fs.promises.writeFile": [
    `node -e "require('fs').promises.writeFile('a.txt','x')"`,
  ],
  "node con heredoc": [
    "node <<'EOF'\nrequire('fs').writeFileSync('a.txt', 'x');\nEOF",
  ],
  "node - con heredoc": [
    "node - <<'EOF'\nimport('fs').then((f) => f.writeFileSync('a.txt', 'x'));\nEOF",
  ],
  "node -p con renameSync": [`node -p "require('fs').renameSync('a','b')"`],
  "ruby -e con File.write": [`ruby -e "File.write('a.txt', 'x')"`],
  "perl -e con open >": [`perl -e 'open(my $f, ">", "a.txt"); print $f "x"'`],
  "node in bash -c": [`bash -c 'node -e "require(1).writeFileSync(2, 3)"'`],
  // 20/12: code piped into an interpreter.
  "echo | python3": [`echo "open('a.txt','w').write('x')" | python3`],
  "printf | node": [
    `printf '%s' "require('fs').writeFileSync('a.txt','x')" | node`,
  ],
  "echo | python3 -": [`echo "open('a','w')" | python3 -`],
  "echo | node -": [`echo "require('fs').appendFileSync('a','x')" | node -`],
  // 20/12: copies and moves into the repository.
  "cp su src/": ["cp /tmp/a.ts src/a.ts", "sviluppatore"],
  "cp -r su docs/": ["cp -r /tmp/dir docs/dir"],
  "cp verso file relativo": ["cp /tmp/a.ts a.ts"],
  "cp -t": ["cp -t src /tmp/a.ts"],
  "cp --target-directory=": ["cp --target-directory=src /tmp/a.ts"],
  "mv su tests/": ["mv /tmp/a.spec.ts tests/a.spec.ts"],
  "mv dentro il repository": ["mv src/a.ts src/b.ts"],
  "install su src/": ["install -m 644 /tmp/a.ts src/a.ts"],
  "rsync su docs/": ["rsync -a /tmp/x/ docs/x/"],
  "cp dopo cd nel repository": [`cd ${repo}/src && cp /tmp/a.ts a.ts`],
  "cp con percorso assoluto nel repo": [`cp /tmp/a ${path.join(repo, "a.ts")}`],
  "cp con variabile sconosciuta": ['cp /tmp/a "$DEST"'],
  "cp con /usr/bin": ["/bin/cp /tmp/a src/a.ts"],
  "cp dopo &&": ["git status && cp /tmp/a src/a.ts"],
  "cp in bash -c": [`bash -c "cp /tmp/a src/a.ts"`],
  "xargs cp": ["ls /tmp/*.ts | xargs -I{} cp {} src/"],
  // 20/12 review: escaped quotes, more writers, dd and ln.
  "python -c con virgolette escapate": [`python3 -c "f=open('src/x',\\"w\\")"`],
  "python -c con virgolette escapate in bash -c": [
    String.raw`bash -c "python3 -c \"f=open('a',\\\"w\\\")\""`,
  ],
  "Path.open con w": [
    `python3 -c "import pathlib; pathlib.Path('a').open('w')"`,
  ],
  "openSync con w": [
    `node -e "require('fs').writeSync(require('fs').openSync('a','w'),'x')"`,
  ],
  "npx tsx -e": [`npx tsx -e "require('fs').writeFileSync('a','x')"`],
  "dd su src/": ["dd if=/tmp/a of=src/a.ts"],
  "dd con bs": ["dd if=/dev/zero of=a.bin bs=1 count=1"],
  "ln -s verso src/": ["ln -s /tmp/a src/a"],
  "ln -sf verso docs/": ["ln -sf /tmp/a docs/a"],
  "find -exec cp verso il repo": [
    "find /tmp -name '*.ts' -exec cp {} src/ \\;",
  ],
  "find -exec cp + verso il repo": [
    "find /tmp -name '*.ts' -exec cp {} src/ +",
  ],
  "python dopo &&": [`git status && python3 -c "open('a','w')"`],
  "python con percorso": [`/usr/bin/python3 -c "open('a','w')"`],
};
for (const [label, [command, agent]] of Object.entries(blocked))
  expect(label, B, bash(command, agent), true);

const allowed = {
  "sed -n in sola lettura": ["sed -n '1,20p' src/app/page.tsx", "revisore"],
  "sed in una pipe": ["git log --oneline | sed 's/a/b/' | head -5"],
  "sed -e senza scrittura": ["sed -e 's/a/b/' src/x.ts"],
  "grep di sed -i": ['grep -rn "sed -i" docs .claude'],
  "commit che cita sed -i": ['git commit -m "blocca sed -i e tee"'],
  "commit da heredoc": ["git commit -F - <<'EOF'\nsed -i -> Edit > tee\nEOF"],
  "perl in lettura": ["perl -ne 'print if /x/' src/x.ts"],
  "awk con confronto": ["awk '$1 > 5' src/x.ts"],
  "node -e con >": ['node -e "console.log(2 > 1)"'],
  "2>&1 e /dev/null": ["npm test 2>&1 >/dev/null"],
  "&>/dev/null": ["npm run check &>/dev/null"],
  "redirezione nella cartella temporanea": [`npm test > ${tmpFile} 2>&1`],
  "redirezione su $TMPDIR": ['npm test > "$TMPDIR/fn-out.log"'],
  "tee nella cartella temporanea": [`npm test | tee ${tmpFile}`],
  "cd nella cartella temporanea": [`cd ${tmpdir()} && echo x > fn-hooks.txt`],
  "body-file da stdin": [
    "node scripts/agenti/gh.mjs comment 3 --body-file - <<'EOF'\nesito: a -> b > c\nEOF",
  ],
  "ed come parola": ['echo "test ed esempio"'],
  "variabile verso la cartella temporanea": [
    `S=${tmpdir()} && npx prettier x.ts > $S/x.ts`,
  ],
  "variabile da mktemp": ['out=$(mktemp) && npm test > "$out"'],
  "${TMPDIR:-/tmp}": ['npm test > "${TMPDIR:-/tmp}/fn-out.log"'],
  "tee con redirezione verso tmp": [`echo x | tee >/dev/null ${tmpFile}`],
  // #630: still allowed.
  "2>&1": ["npm run check 2>&1 | tail -5"],
  ">&2": ["echo errore >&2"],
  "echo x >/dev/null": ["echo x >/dev/null"],
  "scrittura in /tmp": ["echo x > /tmp/fn-hooks-630.txt"],
  "sed -n su src/a.ts": ["sed -n '1,5p' src/a.ts"],
  "tee con >&2": [`echo x | tee >&2 ${tmpFile}`],
  "barra su un carattere speciale": ["echo a\\>b"],
  // #642 review: text the shell does not run does not count.
  "heredoc tra virgolette con JavaScript": [
    `cat > ${tmpFile}.mjs <<'EOF'\nlet n = 0;\nconst f = (a) => a + n;\nexport { f };\nEOF`,
  ],
  "heredoc tra virgolette con markdown": [
    `cat > ${tmpFile}.md <<'EOF'\n# Note\nVietati eval, let, declare -n, export HOME=x e (( a = 1 )).\nEOF`,
  ],
  "testo tra apici a un comando che non è una shell": [
    `printf '%s\\n' 'let x = (a) => a; eval' > ${tmpFile}`,
  ],
  // Writes to a path written in full are not blocked for the text they carry.
  "heredoc con let verso tmp": [
    `cat > ${tmpFile}.mjs <<'EOF'\nlet x = 1;\nEOF`,
  ],
  "heredoc con funzione freccia verso tmp": [
    `cat > ${tmpFile}.mjs <<'EOF'\nconst big = (n) => n > 1;\nEOF`,
  ],
  "testo con eval verso tmp": [`echo "non usare eval" > ${tmpFile}`],
  "grep di eval in /tmp": ['grep -rn "eval" src > /tmp/hits.txt'],
  "eval e scrittura in tmp per intero": [`eval true; echo x > ${tmpFile}`],
  "let e scrittura in tmp per intero": [`let x=1; echo x > ${tmpFile}`],
  "env -i e scrittura in tmp per intero": [
    `env -i bash -c 'echo x > ${tmpFile}'`,
  ],
  "2>&1 con fd a più cifre": ["npm test 2>&1 >&2"],
  // #723: comments are not commands; # inside a word is not a comment.
  "commento che cita una redirezione": ["# mai cat >> src/a.ts\nls"],
  "commento con apostrofo": ["# controllo l'elenco\nls src"],
  "cancelletto dentro una parola": [`echo a#b > ${tmpFile}`],
  "lunghezza di una variabile": ['x=ab; echo "${#x}" ${#x} $#'],
  // 20/12: scripts that only read, print or run files stay allowed.
  "python -c che stampa": [`python3 -c "print(1 + 2)"`],
  "python -c con open in lettura": [
    `python3 -c "print(open('src/a.ts').read())"`,
  ],
  "python -c con open rb": [`python3 -c "open('a.bin', 'rb').read()"`],
  "python -c con json": [
    `python3 -c "import json,sys; print(json.load(sys.stdin)['a'])"`,
  ],
  "python -c con stdout.write": [
    `python3 -c "import sys; sys.stdout.write('x')"`,
  ],
  "echo | python3 che stampa": [`echo "print(1)" | python3 -`],
  "echo | node che legge": [
    `echo "console.log(require('fs').readFileSync('a'))" | node`,
  ],
  "echo con writeFile in una pipe verso grep": [
    `echo "writeFileSync('a','x')" | grep write`,
  ],
  "find -exec cp verso /tmp": [
    "find src -name '*.ts' -exec cp {} /tmp/fn-bk \\;",
  ],
  "find -exec cp + verso /tmp": [
    "find src -name '*.ts' -exec cp {} /tmp/fn-bk +",
  ],
  "dd verso /tmp": ["dd if=src/a.ts of=/tmp/fn-a.ts"],
  "dd verso /dev/null": ["dd if=/dev/zero of=/dev/null count=1"],
  "dd senza of": ["dd if=src/a.ts | head -1"],
  "ln -s dal repo verso /tmp": ["ln -s src/a.ts /tmp/fn-link"],
  "python -c con open w tra virgolette escapate verso tmp, solo lettura": [
    `python3 -c "print(open('a',\\"r\\").read())"`,
  ],
  "Path.open in lettura": [
    `python3 -c "import pathlib; pathlib.Path('a').open('r')"`,
  ],
  "openSync in lettura": [`node -e "require('fs').openSync('a','r')"`],
  "cp verso /tmp": ["cp src/a.ts /tmp/a.ts"],
  "cp verso lo scratchpad": [`cp src/a.ts ${tmpFile}`],
  "cp -r verso /tmp": ["cp -r src /tmp/fn-hooks-src"],
  "cp verso /dev/null": ["cp src/a.ts /dev/null"],
  "mv verso /tmp": ["mv /tmp/a /tmp/b"],
  "mv dal repository verso /tmp": ["mv src/a.ts /tmp/a.ts"],
  "cp -t verso /tmp": ["cp -t /tmp src/a.ts src/b.ts"],
  "cp verso $TMPDIR": ['cp src/a.ts "${TMPDIR:-/tmp}/a.ts"'],
  "git mv": ["git mv src/a.ts src/b.ts"],
  "git mv di una cartella": ["git mv docs/a docs/b"],
  "install -d": ["install -d src/nuova"],
  "rsync verso un altro host": ["rsync -a src/ utente@host:/srv/x/"],
  "rsync verso /tmp": ["rsync -a src/ /tmp/fn-hooks-copia/"],
  "cp senza destinazione": ["cp --help"],
  "grep di cp": ['grep -rn "cp src" docs'],
  "cp citato in un commit": [`git commit -m "blocca cp /tmp/a src/a.ts"`],
  "python esegue uno script": ["python3 scripts/check.py --all"],
  "python -c con output verso tmp": [`python3 -c "print('x')" > ${tmpFile}`],
  "node -e con readFileSync": [
    `node -e "console.log(require('fs').readFileSync('package.json','utf8'))"`,
  ],
  "node -e con JSON": [
    `node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).a)"`,
  ],
  "node esegue gh.mjs": ["node scripts/agenti/gh.mjs issue 4"],
  "node con heredoc di sola lettura": [
    "node <<'EOF'\nconsole.log(require('fs').readdirSync('.'));\nEOF",
  ],
  "node -e con writeFile in un argomento di echo": [
    `echo "writeFileSync('a','x')"`,
  ],
  "grep di writeFileSync": ['grep -rn "writeFileSync(" scripts tests'],
  "commit che cita python -c": [
    `git commit -m "blocca python -c con open('a','w')"`,
  ],
  "gh script con heredoc su stdin": [
    "node scripts/agenti/gh.mjs pr-create --head x --title t --body-file - <<'EOF'\nBlocca python -c e node -e che usano writeFileSync(\nEOF",
  ],
};
for (const [label, [command, agent]] of Object.entries(allowed))
  expect(label, B, bash(command, agent), false);

// #723: commands run from an agent's worktree (.claude/worktrees/agent-*/),
// as the developer in PR #724 and the functional tester in PR #684.
const worktree = path.join(repo, ".claude", "worktrees", "agent-a1b2c3");
g("worktree", "add", "-q", "-b", "feat/spazi", worktree);
const inWorktree = (command, agent, cwd = worktree) => ({
  ...bash(command, agent),
  cwd,
});
const fromWorktree = {
  "worktree: cat >> components.css": [
    "cat >> src/app/components.css <<'EOF'\n.a {}\nEOF",
    "sviluppatore",
  ],
  "worktree: cat >> con commento con apostrofo": [
    "# aggiungo la sezione dell'elenco\ncat >> src/app/components.css <<'EOF'\n.a {}\nEOF",
    "sviluppatore",
  ],
  "worktree: sed -i su un test": [
    "sed -i 's/a/b/' tests/e2e/calendario-settimana.spec.ts",
    "tester-funzionale",
  ],
  "worktree: sed -i con commento con apostrofo": [
    "# tolgo l'attesa\nsed -i 's/a/b/' tests/e2e/calendario-settimana.spec.ts",
    "tester-funzionale",
  ],
  "worktree: sed -i con assegnazione": [
    "LC_ALL=C sed -i 's/a/b/' tests/e2e/calendario-settimana.spec.ts",
    "tester-funzionale",
  ],
};
for (const [label, [command, agent]] of Object.entries(fromWorktree))
  expect(label, B, inWorktree(command, agent), true);
expect(
  "worktree: cd dalla radice e cat >>",
  B,
  inWorktree(
    `cd ${worktree} && cat >> src/app/components.css <<'EOF'\n.a {}\nEOF`,
    "sviluppatore",
    repo,
  ),
  true,
);
expect(
  "worktree: percorso assoluto dalla radice",
  B,
  inWorktree(
    `sed -i 's/a/b/' ${path.join(worktree, "tests/e2e/a.spec.ts")}`,
    "tester-funzionale",
    repo,
  ),
  true,
);
expect(
  "worktree: lettura ammessa",
  B,
  inWorktree(
    "git status && sed -n '1,5p' src/app/components.css",
    "sviluppatore",
  ),
  false,
);

// ${TMPDIR:-dir}: allowed only when both the environment value and dir are temp folders.
const withTmp = { TMPDIR: tmpdir() };
expect(
  "TMPDIR impostata: ${TMPDIR:-src}",
  B,
  bash('echo x > "${TMPDIR:-src}/fn-out.log"'),
  true,
  withTmp,
);
expect(
  "TMPDIR dell'ambiente nel repo",
  B,
  bash('echo x > "$TMPDIR/a.ts"'),
  true,
  { TMPDIR: path.join(repo, "src") },
);
expect(
  "TMPDIR dell'ambiente nel repo con default temporaneo",
  B,
  bash('echo x > "${TMPDIR:-/tmp}/a.ts"'),
  true,
  { TMPDIR: path.join(repo, "src") },
);
expect(
  "TMPDIR impostata: ${TMPDIR:-/tmp}",
  B,
  bash('npm test > "${TMPDIR:-/tmp}/fn-out.log"'),
  false,
  withTmp,
);
expect(
  "TMPDIR impostata ma riassegnata nel comando",
  B,
  bash('TMPDIR=src; echo x > "${TMPDIR:-/tmp}/a.ts"'),
  true,
  withTmp,
);

on("main");
expect("commit su main", B, bash("git commit -m x"), true);
expect(
  "switch poi commit ok",
  B,
  bash("git switch -c feat/x && git commit -m x"),
  false,
);
on("admin/manutenzione");
expect(
  "admin: scrive settings via shell ok",
  B,
  bash("cp settings.json .claude/settings.json"),
  false,
);
expect(
  "admin ma subagente",
  B,
  bash("cp a .claude/settings.json", "sviluppatore"),
  true,
);
expect(
  "admin: push main ancora vietato",
  B,
  bash("git push origin main"),
  true,
);
expect(
  "admin: sed -i ancora vietato",
  B,
  bash("sed -i 's/a/b/' .claude/hooks/guard-bash.mjs"),
  true,
);
expect("admin: redirezione ancora vietata", B, bash("echo x > a.txt"), true);

// ---------- File ----------
const F = "guard-files.mjs";
on("main");
expect("scrittura su main", F, write("src/app/page.tsx"), true);
on("feat/calendario");
expect(
  "pagina su feat ok",
  F,
  write("src/app/(app)/calendario/page.tsx", "sviluppatore"),
  false,
);
expect(".env", F, write(".env.local", "sviluppatore"), true);
expect(".env.example ok", F, write(".env.example"), false);
expect(
  "migrazione da sviluppatore",
  F,
  write("supabase/migrations/1_x.sql", "sviluppatore"),
  true,
);
expect(
  "tipi db da sviluppatore",
  F,
  write("src/types/database.ts", "sviluppatore"),
  true,
);
expect(
  "globals.css su feat",
  F,
  write("src/app/globals.css", "sviluppatore"),
  true,
);
expect(
  "components/ui su feat",
  F,
  write("src/components/ui/Button/Button.tsx", "sviluppatore"),
  true,
);
expect("package.json su feat", F, write("package.json", "sviluppatore"), true);
expect(
  "componente pagina ok",
  F,
  write("src/components/calendario/Week.tsx", "sviluppatore"),
  false,
);
expect(
  "agents da sessione principale non admin",
  F,
  write(".claude/agents/x.md"),
  true,
);
expect("workflow su feat", F, write(".github/workflows/ci.yml"), true);
expect("CLAUDE.md su feat", F, write("CLAUDE.md"), true);
expect(
  "script agenti su feat",
  F,
  write("scripts/agenti/gh.mjs", "sviluppatore"),
  true,
);
expect(
  "seed su db da architetto ok",
  F,
  write("scripts/seed-test-users.ts", "architetto-dati"),
  false,
);
expect("revisore scrive", F, write("src/app/x.ts", "revisore"), true);
expect("revisore scrive docs", F, write("docs/x.md", "revisore"), true);
expect("analista docs ok", F, write("docs/agenti/x.md", "analista"), false);
expect("analista src", F, write("src/x.ts", "analista"), true);
expect(
  "tester funzionale test ok",
  F,
  write("tests/e2e/calendario.spec.ts", "tester-funzionale"),
  false,
);
expect(
  "tester funzionale src",
  F,
  write("src/app/x.tsx", "tester-funzionale"),
  true,
);
expect(
  "tester funzionale screenshot",
  F,
  write("tests/visual/__screenshots__/a.png", "tester-funzionale"),
  true,
);
expect(
  "tester visivo screenshot ok",
  F,
  write("tests/visual/__screenshots__/a.png", "tester-visivo"),
  false,
);
expect(
  "sviluppatore screenshot",
  F,
  write("tests/visual/__screenshots__/a.png", "sviluppatore"),
  true,
);
expect(
  "designer skill ok",
  F,
  write(".claude/skills/design-system/SKILL.md", "designer"),
  false,
);
expect("designer src", F, write("src/app/globals.css", "designer"), true);
expect(
  "documentalista docs ok",
  F,
  write("docs/agenti/LEZIONI.md", "documentalista"),
  false,
);
expect(
  "legale docs ok",
  F,
  write("docs/legale/informativa-privacy.md", "legale-privacy"),
  false,
);
expect(
  "legale src",
  F,
  write("src/app/privacy/page.tsx", "legale-privacy"),
  true,
);
expect(
  "contenuti-seo docs ok",
  F,
  write("docs/marketing/articoli/menu-settimanale.md", "contenuti-seo"),
  false,
);
expect(
  "contenuti-seo src",
  F,
  write("src/app/page.tsx", "contenuti-seo"),
  true,
);
expect(
  "social docs ok",
  F,
  write("docs/marketing/social/settimana-1.md", "social"),
  false,
);
expect("social claude", F, write(".claude/agents/social.md", "social"), true);
expect(
  "infrastruttura docs ok",
  F,
  write("docs/infrastruttura/ripristino.md", "infrastruttura"),
  false,
);
expect(
  "infrastruttura workflow",
  F,
  write(".github/workflows/ci.yml", "infrastruttura"),
  true,
);
expect(
  "fuori dal repo ok",
  F,
  {
    tool_name: "Write",
    tool_input: { file_path: path.join(tmpdir(), "esito.md") },
    agent_type: "revisore",
  },
  false,
);
on("lavoro/shared/design-system");
expect(
  "globals.css su lavoro/shared ok",
  F,
  write("src/app/globals.css", "sviluppatore"),
  false,
);
on("shared/design-system");
expect(
  "globals.css su shared ok",
  F,
  write("src/app/globals.css", "sviluppatore"),
  false,
);
expect(
  "package.json su shared ok",
  F,
  write("package.json", "sviluppatore"),
  false,
);
expect(
  "migrazione su shared",
  F,
  write("supabase/migrations/1_x.sql", "sviluppatore"),
  true,
);
on("db/households");
expect(
  "migrazione architetto su db ok",
  F,
  write("supabase/migrations/1_x.sql", "architetto-dati"),
  false,
);
expect(
  "tipi architetto su db ok",
  F,
  write("src/types/database.ts", "architetto-dati"),
  false,
);
expect(
  "migrazione sviluppatore su db",
  F,
  write("supabase/migrations/1_x.sql", "sviluppatore"),
  true,
);
on("feat/x");
expect(
  "migrazione architetto su feat",
  F,
  write("supabase/migrations/1_x.sql", "architetto-dati"),
  true,
);
on("admin/setup-squadra");
expect("admin: agents ok", F, write(".claude/agents/x.md"), false);
expect("admin: script agenti ok", F, write("scripts/agenti/gh.mjs"), false);
expect("admin: workflow ok", F, write(".github/workflows/ci.yml"), false);
expect(
  "admin: subagente su config",
  F,
  write(".claude/agents/x.md", "sviluppatore"),
  true,
);
expect("admin: .env ancora vietato", F, write(".env"), true);

console.log(`\n${n - fail}/${n} controlli superati`);
process.exit(fail ? 1 : 0);
