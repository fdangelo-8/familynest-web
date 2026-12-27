#!/usr/bin/env node
// PreToolUse hook for Bash: blocks commands that break the team rules.
import os from "node:os";
import path from "node:path";
import { readInput, repoInfo, relativeToRepo, block } from "./lib.mjs";

const ALLOWED_SUPABASE_REF = "yksosqvugiempsldejyt";

const input = readInput();
const cmd = String(input?.tool_input?.command ?? "");
if (!cmd.trim()) process.exit(0);

const agent = String(input.agent_type ?? "");
const { branch } = repoInfo(input.cwd || process.cwd());
const admin = !agent && branch.startsWith("admin/");

/** [pattern, reason, allowedInAdminSession] */
const rules = [
  // Git: main is protected, history is never rewritten.
  [
    /\bgit\s+push\b[^;&|\n]*\s(\S+:)?(refs\/heads\/)?main(\s|$)/,
    "push su main vietato: apri una PR.",
    false,
  ],
  [
    /\bgit\s+push\b[^;&|\n]*\s(--force(?!-with-lease)|-f)(\s|$)/,
    "usa solo --force-with-lease e solo sul tuo branch.",
    false,
  ],
  [
    /\bgit\s+push\b[^;&|\n]*\s(--delete|--mirror|-d)(\s|$)/,
    "cancellare o rispecchiare branch remoti è vietato.",
    false,
  ],
  [
    /\bgit\s+push\b[^;&|\n]*\s:\S+/,
    "cancellare branch remoti è vietato.",
    false,
  ],
  [
    /\bgit\s+(filter-branch|filter-repo|replace)\b/,
    "riscrivere la storia è vietato.",
    false,
  ],
  [
    /\bgit\s+config\b[^;&|\n]*core\.hooksPath/,
    "non modificare gli hook di git.",
    false,
  ],
  [/--no-verify\b/, "non saltare i controlli con --no-verify.", false],
  [
    /\bgit\s+update-ref\b[^;&|\n]*\brefs\/heads\/main\b/,
    "non toccare main.",
    false,
  ],

  // GitHub: no merges, approvals, repository administration or secrets.
  [/\bgh\s+pr\s+merge\b/, "il merge lo fa solo Francesco.", false],
  [
    /(^|[;&|]\s*|\$\(\s*)gh\s+(issue|pr|label|project)\s/,
    "i comandi gh issue/pr/label/project non funzionano nelle sessioni di Claude Code (GraphQL non disponibile). Usa node scripts/agenti/gh.mjs (lancialo senza argomenti per l'elenco dei comandi).",
    false,
  ],
  [
    /\bgh\s+pr\s+review\b[^;&|\n]*(--approve|-a)(\s|$)/,
    "gli agenti non approvano PR: scrivi l'esito come commento.",
    false,
  ],
  [
    /\bgh\s+(secret|variable|ruleset|auth\s+token|repo\s+(delete|edit|rename|archive|set-default))\b/,
    "operazione riservata a Francesco.",
    false,
  ],
  [
    /\bgh\s+api\b[^;&|\n]*\/(merges?|secrets|protection|rulesets|collaborators|hooks|keys|environments)\b/,
    "operazione GitHub riservata a Francesco.",
    false,
  ],
  [
    /\bgh\s+api\b[^;&|\n]*(-X|--method)\s*DELETE\b/,
    "cancellazioni via API GitHub vietate.",
    false,
  ],
  [
    /\bgh\s+(issue|pr|release)\s+delete\b/,
    "non si cancellano issue, PR o release.",
    false,
  ],
  [
    /\bgh\s+workflow\s+(disable|enable)\b/,
    "non si disattivano i workflow.",
    false,
  ],

  // Supabase: only local development; remote changes happen in CI after merge.
  [
    /\bsupabase\s+(login|link|unlink|projects|orgs|secrets|branches|functions\s+deploy|db\s+(push|pull|dump|remote)|migration\s+(repair|up|fetch)|storage)\b/,
    "operazioni Supabase remote vietate: le migrazioni le applica la CI dopo il merge.",
    false,
  ],
  [
    /\bsupabase\b[^;&|\n]*(--db-url|--project-ref|--project-id|--linked)\b/,
    "niente connessioni al database remoto: lavora sul database locale.",
    false,
  ],
  [
    /\b(psql|pg_dump|pg_restore|pg_dumpall)\b[^;&|\n]*(supabase\.(co|com)|pooler\.)/,
    "connessioni dirette al database remoto vietate.",
    false,
  ],
  [
    /\bSUPABASE_(ACCESS_TOKEN|DB_URL)\b/,
    "non usare token o stringhe di connessione Supabase remote.",
    false,
  ],

  // Secrets: never print or move them.
  [
    /\b(cat|less|more|head|tail|bat|strings|grep|rg|sed|awk|cp|mv|scp|rsync|base64|xxd|od)\b[^;&|\n]*(^|[\s/'"=])\.env(\.[\w-]+)?(?<!\.example)(\s|$|['"])/,
    "i file .env non si leggono né si copiano: le variabili sono già nell'ambiente.",
    false,
  ],
  [
    /(^|[;&|]\s*)(printenv|env|export\s+-p|set)\s*($|[|;&>])/,
    "non stampare tutte le variabili d'ambiente.",
    false,
  ],
  [
    /\b(echo|printf|printenv)\b[^;&|\n]*\b(SUPABASE_SECRET_KEY|[A-Z_]*(TOKEN|SECRET|PASSWORD|PRIVATE)[A-Z_]*)\b/,
    "non stampare segreti.",
    false,
  ],
  [
    /\b(curl|wget)\b[^;&|\n]*\$\{?[A-Z_]*(KEY|TOKEN|SECRET|PASSWORD)/,
    "non inviare segreti con curl o wget.",
    false,
  ],

  // Destructive filesystem operations.
  [
    /\brm\s+-[a-zA-Z]*[rR][a-zA-Z]*\s+(-[a-zA-Z]+\s+)*(\/|~|\$HOME|\.|\.\/|\*|\.\/\*)(\s|$)/,
    "cancellazione distruttiva vietata.",
    false,
  ],
  [
    /\brm\b[^;&|\n]*(\.git(\s|\/|$)|supabase\/migrations|tests\/visual\/__screenshots__|docs\/mockup)/,
    "non cancellare storia git, migrazioni, mockup o screenshot di riferimento.",
    false,
  ],
  [
    /\bgit\s+(clean\s+-[a-zA-Z]*[fdx]|reset\s+--hard\s+(?!HEAD\b|origin\/(feat|shared|fix|db|docs|chore)\/))/,
    "operazione git distruttiva: conserva il lavoro con un commit.",
    false,
  ],
  [/\bchmod\s+(-R\s+)?777\b/, "permessi troppo aperti.", false],
  [/(^|[;&|]\s*)sudo\b/, "sudo non consentito.", true],

  // Team configuration through the shell.
  [
    /(>{1,2}|\btee\b|\bsed\s+-i|\bcp\b|\bmv\b|\brm\b|\bln\b)[^;&|\n]*(\.claude\/(settings[\w.-]*\.json|hooks|agents|commands)|\.github\/|scripts\/agenti\/|CLAUDE\.md)/,
    "configurazione di agenti, hook e CI modificabile solo in una sessione di manutenzione su branch admin/*.",
    true,
  ],
  // Database files through the shell (bypassing the file guard).
  [
    /(>{1,2}|\btee\b|\bsed\s+-i|\bcp\b|\bmv\b|\bln\b)[^;&|\n]*(supabase\/(migrations|tests|seed)|src\/types\/database\.ts)/,
    "i file del database si modificano solo con gli strumenti di modifica, dall'architetto dati.",
    true,
  ],
];

for (const [re, reason, adminOk] of rules) {
  if (adminOk && admin) continue;
  if (re.test(cmd)) block(`${reason}\nComando: ${cmd.slice(0, 300)}`);
}

// ---------------------------------------------------------------------------
// Files change only through the Edit and Write tools (Francesco, 05/11): no
// in-place editors (sed -i, perl -i, ruby -i, awk -i inplace, ed, ex) on any
// path, and no redirection or tee into a repository file. Applies to every
// agent and to maintenance sessions too. Reading commands stay allowed.
const EDIT_ONLY =
  "i file si modificano solo con gli strumenti Edit e Write: niente modifiche dalla riga di comando (regola di Francesco del 05/11). Se Edit o Write non sono disponibili, fermati con BLOCCATO.";

// Start of a simple command, possibly behind variable assignments (LC_ALL=C)
// and a wrapper (sudo, env, xargs, find -exec...).
const AT_CMD = String.raw`(?:^|[\n;&|({\x60]|\$\(|(?:^|\s)(?:then|do|else|if|while|until|!|-exec|-execdir|-ok|-okdir))\s*(?:[A-Za-z_]\w*=\S*\s+)*(?:(?:sudo|env|command|builtin|exec|nohup|timeout|time|nice|ionice|stdbuf|xargs|busybox)(?:\s[^;&|\n]*?)?\s)?(?:\S*\/)?`;
const ARGS = String.raw`\s(?:[^;&|\n]*?\s)?`;
const IN_PLACE = [
  String.raw`g?sed${ARGS}(?:-[nErsuz]*i|--in-place)`,
  String.raw`perl${ARGS}-[aclnpsTtuUwWX0-9]*i`,
  String.raw`ruby${ARGS}-[acdlnpsvwWy0-9]*i`,
  String.raw`g?awk${ARGS}(?:-i\s*|--include(?:=|\s+))inplace\b`,
  String.raw`(?:ed|ex)(?=\s|$)`,
  String.raw`n?vim?${ARGS}(?:-[Ees]+|-c|\+)`,
].map((p) => new RegExp(`${AT_CMD}(?:${p})`));
const CD = new RegExp(String.raw`${AT_CMD}(?:cd|pushd)(?=\s|$|[;&|)])`, "g");
const TEE = new RegExp(String.raw`${AT_CMD}tee(?=\s|$)`, "g");
const ASSIGN = /(?:^|[\n;&|(]|\bexport|\blocal)\s*([A-Za-z_]\w*)=/g;
// Output redirections: >, >>, >| (before >, or it reads as > and a pipe), <>
// (read-write), each with an optional fd or &, and >&word when word is not an
// fd. Outside quotes a > is a redirection even when attached to a word (a=>f).
// 2>&1, >&2 and >&- only duplicate or close a descriptor and do not match.
const REDIRECT =
  /(?<![<>&])(?:\d+|&)?(?:>\||>>?|<>)(?:&(?!(?:\d+|-)(?=$|[\s;&|()<>])))?(?![&(>])/g;
// A redirection operator inside a command's arguments (to skip it with its target).
const REDIRECT_OP = /^(?:\d+|&)?(?:>\||>>?|<<<|<<-?|<>|<)&?/;
const SHELL_BEFORE =
  /(?:^|[\s;&|(])(?:(?:ba|da|k|z)?sh|eval|su|watch|ssh)\b[^;&|\n]*$/;
// Quotes are dropped around these words. Not ~ or =: quoted, they are no
// longer a tilde expansion or an assignment.
const SIMPLE_WORD = /^[\w./+:@%,-]*$/;
// System temp folders; a temp variable must point inside one of them.
const TEMP_ROOTS = [
  "/tmp",
  "/var/tmp",
  "/private/tmp",
  "/var/folders",
  "/private/var/folders",
];
// The command may change a folder variable (temp folders or HOME): it assigns,
// exports, reads into or unsets one, or uses a construct that can change any
// variable indirectly (eval, namerefs, let, arithmetic assignment, env -u/-i).
// Together with a file write the command is blocked: strict on purpose.
const DIR_NAMES = String.raw`(?:TMPDIR|TMP|TEMP|RUNNER_TEMP|HOME)`;
const DIR_TOUCH = [
  String.raw`\b${DIR_NAMES}(?:\[[^\]]*\])?\+?=`,
  String.raw`\$\{${DIR_NAMES}:?=`,
  String.raw`\b(?:unset|export|declare|typeset|readonly|local|read|for|printf\s+-v|mapfile|readarray)\b[^;&|\n]*\b${DIR_NAMES}\b`,
  String.raw`\beval\b`,
  String.raw`\b(?:declare|typeset|local)\b(?:\s+[-+]\w+)*\s+-\w*n`,
  String.raw`(?:^|[\s;&|(\x60])let\s`,
  String.raw`\(\((?:[^)]|\)(?!\)))*?(?<![=!<>])=(?!=)`,
  String.raw`\benv\b[^;&|\n]*\s(?:-[a-zA-Z]*[iu]\S*|--unset\S*|--ignore-environment|-)(?=\s|$)`,
  String.raw`\bexec\b(?:\s+-\w+)*\s+-\w*c`,
].map((p) => new RegExp(p));
const DIR_NAME = new RegExp(String.raw`\b${DIR_NAMES}\b`);
const DIR_DEFAULT_ASSIGN = new RegExp(String.raw`\$\{${DIR_NAMES}:?=`);
const SETTER_BEFORE =
  /\b(?:unset|export|declare|typeset|readonly|local|read|for|printf|mapfile|readarray|let|env|eval)\b[^;&|\n]*$/;
// $TMPDIR, ${TMPDIR} and ${TMPDIR:-default} (also with -, := and =).
const TEMP_VAR =
  /^\$(?:\{(TMPDIR|TMP|TEMP|RUNNER_TEMP)(?:(:?)[-=]([^}]*))?\}|(TMPDIR|TMP|TEMP|RUNNER_TEMP)\b)/;

const ANSI_C = { n: "\n", t: "\t", r: "\r", a: "\x07", b: "\b", e: "\x1b" };
Object.assign(ANSI_C, { E: "\x1b", f: "\f", v: "\v" });

/** Text of a $'...' string, with its backslash escapes decoded. */
function decodeAnsiC(raw) {
  return raw.replace(
    /\\(?:x([0-9a-fA-F]{1,2})|u([0-9a-fA-F]{1,4})|U([0-9a-fA-F]{1,8})|([0-7]{1,3})|c(.)|(.))/gs,
    (_, x, u, U, oct, ctl, ch) => {
      const hex = x ?? u ?? U;
      if (hex) return String.fromCodePoint(Number.parseInt(hex, 16) % 0x110000);
      if (oct) return String.fromCharCode(Number.parseInt(oct, 8) & 0xff);
      if (ctl) return String.fromCharCode(ctl.charCodeAt(0) & 0x1f);
      return ANSI_C[ch] ?? ch;
    },
  );
}

/**
 * Masks quoted text and heredoc bodies so that only real shell syntax is
 * matched. `masked` and `plain` have the same length: `plain` keeps the text,
 * `masked` replaces quoted content with \0. Quotes around simple words are
 * dropped (-i'' → -i, 'inplace' → inplace). Comments are masked too: an
 * apostrophe in a comment (# l'elenco) must not open a quote that would hide
 * the rest of the command.
 */
function scan(src) {
  let masked = "";
  let plain = "";
  const strings = [];
  const heredocs = [];
  const pending = [];
  const put = (m, p = m) => {
    masked += m;
    plain += p;
  };
  let i = 0;
  // True where a new word starts: there, and only there, # opens a comment.
  let wordStart = true;
  while (i < src.length) {
    const c = src[i];
    if (c === "#" && wordStart) {
      let e = src.indexOf("\n", i);
      if (e < 0) e = src.length;
      const text = src.slice(i, e);
      put("\0".repeat(text.length), text);
      i = e;
      continue;
    }
    // Not after < or >: >#f stays a redirection target (strict on purpose).
    const prevStart = wordStart;
    wordStart = /[\s;&|()]/.test(c);
    if (c === "\\") {
      if (src[i + 1] === "\n") wordStart = prevStart;
      // An escaped word character is just that character (\sed is sed). Not
      // ~ (no tilde expansion once escaped) nor = (no longer an assignment).
      if (/[\w./+:@%,-]/.test(src[i + 1] ?? "")) put(src[i + 1]);
      // Backslash and newline: a line continuation, both disappear (se\⏎d is sed).
      else if (src[i + 1] === "\n") put("");
      else {
        const pair = src.slice(i, i + 2);
        put(c + "\0".repeat(pair.length - 1), pair);
      }
      i += 2;
      continue;
    }
    // Locale quoting $"..." is a double-quoted string: drop the $.
    if (c === "$" && src[i + 1] === '"') {
      i++;
      continue;
    }
    // ANSI-C quoting $'...': decoded, then treated like any quoted text.
    if (c === "$" && src[i + 1] === "'") {
      let j = i + 2;
      while (j < src.length && src[j] !== "'") j += src[j] === "\\" ? 2 : 1;
      const raw = src.slice(i + 2, j);
      const text = decodeAnsiC(raw);
      if (SIMPLE_WORD.test(text)) put(text);
      else {
        strings.push({ text, double: false, before: masked });
        const close = j < src.length ? "'" : "";
        put(`$'${"\0".repeat(raw.length)}${close}`, `$'${raw}${close}`);
      }
      i = j + 1;
      continue;
    }
    if (src.startsWith("<<", i) && src[i + 2] !== "<") {
      const h = /^<<(-?)[ \t]*(['"]?)([\w.-]+)\2/.exec(src.slice(i));
      if (h) {
        pending.push({
          delim: h[3],
          strip: !!h[1],
          quoted: !!h[2],
          before: masked.slice(masked.lastIndexOf("\n") + 1),
        });
        put(h[0]);
        i += h[0].length;
        continue;
      }
    }
    if (c === "'" || c === '"') {
      let j = i + 1;
      while (j < src.length && src[j] !== c)
        j += c === '"' && src[j] === "\\" ? 2 : 1;
      const text = src.slice(i + 1, j);
      if (SIMPLE_WORD.test(text)) put(text);
      else {
        strings.push({ text, double: c === '"', before: masked });
        const close = j < src.length ? c : "";
        put(c + "\0".repeat(text.length) + close, c + text + close);
      }
      i = j + 1;
      continue;
    }
    if (c === "\n" && pending.length) {
      put("\n");
      i++;
      pending.forEach((h, k) => {
        if (k > 0 && src[i] === "\n") {
          put("\n");
          i++;
        }
        let text = "";
        while (i < src.length) {
          let e = src.indexOf("\n", i);
          if (e < 0) e = src.length;
          const line = src.slice(i, e);
          if ((h.strip ? line.replace(/^\t+/, "") : line) === h.delim) {
            put("\0".repeat(line.length), line);
            i = e;
            break;
          }
          const take = src.slice(i, e + 1);
          text += take;
          put("\0".repeat(take.length), take);
          i += take.length;
        }
        heredocs.push({ ...h, text });
      });
      pending.length = 0;
      continue;
    }
    put(c);
    i++;
  }
  return { masked, plain, strings, heredocs };
}

/**
 * Command substitutions ($(...) and backticks) inside a text. $((...)) is
 * taken too: the check is deliberately strict and looks inside it.
 */
function substitutions(text) {
  const out = [];
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "`") {
      const j = text.indexOf("`", i + 1);
      if (j < 0) break;
      out.push(text.slice(i + 1, j));
      i = j;
    } else if (text.startsWith("$(", i)) {
      let depth = 1;
      let j = i + 2;
      for (; j < text.length && depth; j++)
        depth += text[j] === "(" ? 1 : text[j] === ")" ? -1 : 0;
      out.push(text.slice(i + 2, depth ? j : j - 1));
      i = j - 1;
    }
  }
  return out;
}

/** Quoted or heredoc text that the shell will run as commands. */
function innerCommands({ strings, heredocs }) {
  const inner = [];
  for (const s of strings) {
    // The shell removes the backslash before \" \\ \$ \` in double quotes.
    if (SHELL_BEFORE.test(s.before))
      inner.push(s.double ? s.text.replace(/\\([\\"$`])/g, "$1") : s.text);
    else if (s.double) inner.push(...substitutions(s.text));
  }
  for (const h of heredocs) {
    if (SHELL_BEFORE.test(h.before)) inner.push(h.text);
    else if (!h.quoted) inner.push(...substitutions(h.text));
  }
  return inner;
}

/**
 * One shell word starting at `i`, with quotes removed. A leading ~ that is
 * quoted or escaped, or a leading $ in single quotes or escaped, is literal:
 * the word gets a ./ prefix so that it is not expanded later.
 */
function readWord(s, i) {
  while (s[i] === " " || s[i] === "\t") i++;
  let word = "";
  let literal = false;
  for (; i < s.length; i++) {
    const c = s[i];
    if (/[\s;&|()<>]/.test(c)) break;
    if (c === "\\") {
      if (!word && /[~$]/.test(s[i + 1] ?? "")) literal = true;
      word += s[++i] ?? "";
      continue;
    }
    if (c === "'" || c === '"') {
      let j = i + 1;
      if (!word && (s[j] === "~" || (c === "'" && s[j] === "$")))
        literal = true;
      while (j < s.length && s[j] !== c) {
        if (c === '"' && s[j] === "\\") j++;
        word += s[j] ?? "";
        j++;
      }
      i = j;
      continue;
    }
    word += c;
  }
  return { word: literal ? `./${word}` : word, end: i };
}

/** True for a path inside a system temp folder (the scratchpad is in /tmp). */
function isTempDir(p) {
  if (!p || !path.isAbsolute(p)) return false;
  const abs = path.resolve(p);
  return TEMP_ROOTS.some((r) => abs === r || abs.startsWith(`${r}/`));
}

/** Absolute path of a target, or null when it cannot be known (variables). */
function resolveTarget(word, cwd, vars = {}) {
  let w = word;
  if (w === "~" || w.startsWith("~/")) w = os.homedir() + w.slice(1);
  // Temp variables come from the hook's environment (a command that sets
  // them and writes a file is blocked before this) and must point to a temp
  // folder; with ${VAR:-dir} the default must be a temp folder as well.
  w = w.replace(TEMP_VAR, (_, name, colon, fallback, bare) => {
    const value = process.env[name || bare];
    if (fallback === undefined) {
      // Empty or unset expands to nothing, as in the shell ($TMPDIR/x is /x).
      if (!value) return "";
      return isTempDir(value) ? value : "$untrusted";
    }
    if (value && !isTempDir(value)) return "$untrusted";
    if (!isTempDir(fallback)) return "$untrusted";
    // Without the colon the default applies only when the variable is unset.
    return colon ? value || fallback : (value ?? fallback);
  });
  w = w.replace(/^\$(?:\{HOME\}|HOME\b)/, os.homedir());
  w = w.replace(/^\$(?:\{(\w+)\}|(\w+))/, (all, a, b) => vars[a || b] ?? all);
  if (/[$`*?]/.test(w)) return null;
  if (path.isAbsolute(w)) return w;
  return cwd ? path.resolve(cwd, w) : null;
}

/** True when writing to `word` would change a file inside a git repository. */
function isRepoFile(word, cwd, vars) {
  if (!word || word === "-" || word.startsWith("/dev/")) return false;
  const abs = resolveTarget(word, cwd, vars);
  if (!abs) return true; // unknown target: only temp variables are allowed
  if (abs.startsWith("/dev/")) return false;
  return !!relativeToRepo(abs, cwd).root;
}

/**
 * First repository file written by a redirection or by tee, if any. With
 * `tempTouched` (the command may change a folder variable, see DIR_TOUCH)
 * every file written counts, temp folders included.
 */
function redirectTarget(masked, plain, cwd, tempTouched) {
  // Variables assigned in the same command (S=/tmp/x, out=$(mktemp)) and cd
  // steps, in order, so that a target is resolved as the shell would.
  const steps = [];
  for (const m of masked.matchAll(ASSIGN)) {
    const at = m.index + m[0].length;
    steps.push({ at, name: m[1] });
  }
  for (const m of masked.matchAll(CD))
    steps.push({ at: m.index + m[0].length, cd: true });
  steps.sort((a, b) => a.at - b.at);
  const states = [];
  let dir = cwd;
  let vars = {};
  let dirViaVar = false;
  for (const s of steps) {
    if (s.cd) {
      const { word } = readWord(plain, s.at);
      // cd with no argument, -, a variable or ~: the folder depends on variables.
      if (!word || word === "-" || /\$/.test(word) || word.startsWith("~"))
        dirViaVar = true;
      dir = !word
        ? os.homedir()
        : word === "-"
          ? null
          : resolveTarget(word, dir, vars);
    } else {
      const { word } = readWord(plain, s.at);
      const value = plain.startsWith("$(mktemp", s.at)
        ? path.join(os.tmpdir(), "mktemp")
        : word === ""
          ? ""
          : resolveTarget(word, dir, vars);
      vars = { ...vars, [s.name]: value ?? "$unknown" };
    }
    states.push({ at: s.at, dir, vars, dirViaVar });
  }
  const stateAt = (pos) => {
    let st = { dir: cwd, vars: {}, dirViaVar: false };
    for (const x of states) if (x.at < pos) st = x;
    return st;
  };
  // With a construct that may change a folder variable, a write whose path
  // goes through a variable or ~ (or is relative after a cd that did) is
  // blocked: its real target cannot be known. Paths written in full are
  // checked as usual, whatever text the command contains.
  const writes = (word, pos) => {
    const st = stateAt(pos);
    const throughVar =
      /\$/.test(word) ||
      word.startsWith("~") ||
      (!path.isAbsolute(word) && st.dirViaVar);
    if (tempTouched && throughVar && word !== "-" && !word.startsWith("/dev/"))
      return { word, viaVar: true };
    return isRepoFile(word, st.dir, st.vars) ? { word, viaVar: false } : null;
  };
  for (const m of masked.matchAll(REDIRECT)) {
    const { word } = readWord(plain, m.index + m[0].length);
    const hit = writes(word, m.index);
    if (hit) return hit;
  }
  for (const m of masked.matchAll(TEE)) {
    let at = m.index + m[0].length;
    let noMoreOptions = false;
    for (;;) {
      while (plain[at] === " " || plain[at] === "\t") at++;
      // A redirection among the arguments (tee >/dev/null file): skip it and
      // its target, checked by the loop above, and keep reading tee's files.
      const op = REDIRECT_OP.exec(masked.slice(at));
      if (op && /[<>]/.test(op[0])) {
        // Skip the target (or the fd of 2>&1) together with the operator.
        at = readWord(plain, at + op[0].length).end;
        continue;
      }
      if (at >= plain.length || /[;&|()\n]/.test(plain[at])) break;
      const { word, end } = readWord(plain, at);
      if (end === at) break;
      at = end;
      // After -- every argument is a file, even one starting with -.
      const hit =
        (noMoreOptions || !word.startsWith("-")) && writes(word, m.index);
      if (hit) return hit;
      if (word === "--") noMoreOptions = true;
    }
  }
  return null;
}

// Inline code given to an interpreter (python -c, node -e, ruby -e, perl -e,
// deno eval, bun -e) or fed to it on stdin (python3 - <<EOF, node <<EOF).
const INTERPRETER = String.raw`(?:python[\d.]*|node(?:js)?|tsx|ts-node|bun|deno|ruby|perl)`;
const INLINE_CODE_BEFORE = new RegExp(
  String.raw`(?:^|[\s;&|(])(?:\S*\/)?(?:${INTERPRETER}\b[^;&|\n]*\s-[a-zA-Z]*[ceEp]|deno\s+eval|${INTERPRETER}\b[^;&|\n]*\s--(?:eval|print))\s*$`,
);
// Stdin only: the interpreter has options at most, no script file (so
// `node scripts/agenti/gh.mjs ... --body-file - <<EOF` is not matched).
const INTERPRETER_STDIN_BEFORE = new RegExp(
  String.raw`(?:^|[\s;&|(])(?:\S*\/)?${INTERPRETER}(?:\s+-\S*)*\s*$`,
);
// Calls that write, copy, move or truncate files in each language. Reading
// (open("f"), readFileSync, File.read) is not matched.
const FILE_WRITE_CODE = [
  // Python: open() in a write, append or exclusive mode; pathlib; shutil; os.
  // Quotes may be escaped (\"w\") when the code sits in a double-quoted string.
  /\bopen\s*\([^,()]*,\s*(?:mode\s*=\s*)?\\*['"][rbtU]*[wax][rbtU+]*\\*['"]/,
  /\bopen\s*\([^,()]*,\s*(?:mode\s*=\s*)?\\*['"][rbtU]*\+[rbtU]*\\*['"]/,
  /\bopen\s*\([^)]*\bmode\s*=\s*\\*['"][rbtU]*[wax+]/,
  // Path("f").open("w"), and Node openSync with a write flag.
  /\.open\s*\(\s*\\*['"][rbtU]*[wax+][rbtU+]*\\*['"]/,
  /\bopenSync\s*\([^,()]*,\s*\\*['"][wa]/,
  /\.write_(?:text|bytes)\s*\(/,
  /\bshutil\.(?:copy\w*|move|copytree)\s*\(/,
  /\bos\.(?:rename|replace|truncate)\s*\(/,
  // Node, Bun, Deno.
  /\b(?:writeFile(?:Sync)?|appendFile(?:Sync)?|createWriteStream|copyFile(?:Sync)?|cpSync|rename(?:Sync)?|truncate(?:Sync)?|writeTextFile(?:Sync)?|writeFileSync)\s*\(/,
  /\bBun\.write\s*\(/,
  /\bDeno\.write\w*\s*\(/,
  // Ruby and Perl.
  /\b(?:File|IO)\.(?:write|binwrite|rename)\b/,
  /\bFile\.open\s*\([^)]*['"][wa]/,
  /\bFileUtils\.(?:cp|mv|touch)\w*/,
  /\bopen\s*\(?\s*(?:my\s+)?\$?\w+\s*,\s*['"]\s*\+?>/,
];
const SCRIPT_WRITE =
  "i file si modificano solo con gli strumenti Edit e Write: niente script Python o Node (né Ruby, Perl, Deno, Bun) che scrivono file (regola di Francesco del 05/11, controllo aggiunto il 20/12). Usa Edit o Write; se non sono disponibili, fermati con BLOCCATO.";

// A pipe into an interpreter that reads its code from stdin (| python3 -).
const PIPE_INTO_INTERPRETER = new RegExp(
  String.raw`\|&?\s*(?:\S*\/)?${INTERPRETER}(?:\s+-\S*)*\s*(?=$|[;&|\n)])`,
  "g",
);

/** True when inline code, a heredoc or piped text for an interpreter writes files. */
function scriptWrites({ masked, plain, strings, heredocs }) {
  const writes = (code) => FILE_WRITE_CODE.some((re) => re.test(code));
  if (
    strings.some((s) => INLINE_CODE_BEFORE.test(s.before) && writes(s.text)) ||
    heredocs.some(
      (h) => INTERPRETER_STDIN_BEFORE.test(h.before) && writes(h.text),
    )
  )
    return true;
  // echo '...' | python3, printf ... | node -: the code is what comes before.
  for (const m of masked.matchAll(PIPE_INTO_INTERPRETER))
    if (writes(plain.slice(0, m.index))) return true;
  return false;
}

// Copies and moves into the repository: cp, mv, install, rsync (git mv starts
// with git, so it is not matched). The destination is -t DIR or the last
// word; install -d only makes folders and is left alone.
const COPY_CMD = new RegExp(
  String.raw`${AT_CMD}(?:cp|mv|install|rsync|ln|dd)(?=\s)`,
  "g",
);
const COPY_TARGET_OPTION = /^(?:-[a-zA-Z]*t|--target-directory)$/;

/** Words of the command starting at `at`, redirections skipped. */
function commandWords(masked, plain, at) {
  const words = [];
  for (;;) {
    while (plain[at] === " " || plain[at] === "\t") at++;
    const op = REDIRECT_OP.exec(masked.slice(at));
    if (op && /[<>]/.test(op[0])) {
      at = readWord(plain, at + op[0].length).end;
      continue;
    }
    if (at >= plain.length || /[;&|()\n]/.test(plain[at])) break;
    const { word, end } = readWord(plain, at);
    if (end === at) break;
    words.push(word);
    at = end;
  }
  return words;
}

/** First repository destination of a cp, mv, install or rsync, if any. */
function copyTarget(masked, plain, cwd) {
  for (const m of masked.matchAll(COPY_CMD)) {
    const at = m.index + m[0].length;
    // Folder after the cd steps that come before this command.
    let dir = cwd;
    for (const c of masked.matchAll(CD)) {
      if (c.index + c[0].length > at) break;
      const { word } = readWord(plain, c.index + c[0].length);
      dir = word ? resolveTarget(word, dir) : os.homedir();
      if (!dir) dir = cwd;
    }
    const words = commandWords(masked, plain, at);
    // The end of find -exec (\; or +) is not a destination.
    if (words.includes("{}") && /^[;+]$/.test(words.at(-1) ?? "")) words.pop();
    // dd writes to of=FILE.
    if (/dd$/.test(m[0])) {
      const of = words.find((w) => w.startsWith("of="));
      if (of && isRepoFile(of.slice(3), dir)) return of.slice(3);
      continue;
    }
    // In rsync -t means --times, not a target folder.
    const rsync = /rsync$/.test(m[0]);
    const install = /install$/.test(m[0]);
    let targetDir = null;
    let dashD = false;
    const positional = [];
    let optionsDone = false;
    for (let k = 0; k < words.length; k++) {
      const w = words[k];
      const isOption = !optionsDone && w.startsWith("-") && w !== "-";
      if (!optionsDone && w === "--") optionsDone = true;
      else if (!isOption) positional.push(w);
      else if (w.startsWith("--target-directory="))
        targetDir = w.slice("--target-directory=".length);
      else if (!rsync && COPY_TARGET_OPTION.test(w))
        targetDir = words[++k] ?? null;
      else if (!rsync && /^-[a-zA-Z]*t.+/.test(w) && !w.startsWith("--"))
        targetDir = w.slice(w.indexOf("t") + 1);
      else if (install && /^-[a-zA-Z]*d[a-zA-Z]*$/.test(w)) dashD = true;
    }
    if (dashD) continue;
    const dest =
      targetDir ?? (positional.length >= 2 ? positional.at(-1) : null);
    // rsync host:path and user@host:path are remote, not the repository.
    if (!dest || /^[^/.~$][^/]*:/.test(dest)) continue;
    if (isRepoFile(dest, dir)) return dest;
  }
  return null;
}

/** Reason to block when the command edits files from the shell, else null. */
function shellEdit(command, cwd, tempTouched, depth = 0) {
  const parsed = scan(command);
  if (IN_PLACE.some((re) => re.test(parsed.masked))) return EDIT_ONLY;
  if (scriptWrites(parsed)) return SCRIPT_WRITE;
  // Maintenance sessions on admin/* keep copying configuration files (see the
  // admin rule above); every other session may not copy into the repository.
  const copied = admin ? null : copyTarget(parsed.masked, parsed.plain, cwd);
  if (copied)
    return `${EDIT_ONLY} Copie e spostamenti (cp, mv, install, rsync) verso file del repository sono vietati (qui: ${copied}); restano permessi verso la cartella temporanea, lo scratchpad e /dev/null, e git mv.`;
  const hit = redirectTarget(parsed.masked, parsed.plain, cwd, tempTouched);
  const target = hit?.word;
  if (hit?.viaVar)
    return `${EDIT_ONLY} Il comando scrive un file attraverso una variabile o ~ (qui: ${target}) e può cambiare una variabile di cartella (TMPDIR, TMP, TEMP, RUNNER_TEMP o HOME, anche con eval, let, declare -n, assegnazioni aritmetiche, env -u/-i o exec -c): scrivi il percorso temporaneo per esteso.`;
  if (target)
    return `${EDIT_ONLY} Redirezioni e tee verso file del repository sono vietate (qui: ${target}); restano permesse verso la cartella temporanea, lo scratchpad e /dev/null.`;
  if (depth >= 3) return null;
  for (const inner of innerCommands(parsed)) {
    const reason = shellEdit(inner, cwd, tempTouched, depth + 1);
    if (reason) return reason;
  }
  return null;
}

/**
 * True when the command may change a folder variable. Checked on the raw text
 * (quotes included), on the text with escapes and simple quotes removed, and
 * on the commands nested in it (sh -c, $(...), heredocs for a shell).
 */
function touchesDirVars(text, depth = 0) {
  const parsed = scan(text);
  // The command itself, outside quotes and heredoc bodies.
  if (DIR_TOUCH.some((re) => re.test(parsed.masked))) return true;
  for (const s of parsed.strings) {
    // A quoted argument of a builtin that sets variables (export "TMPDIR=...").
    if (DIR_NAME.test(s.text) && SETTER_BEFORE.test(s.before)) return true;
    // ${TMPDIR:=...} still assigns inside double quotes.
    if (s.double && DIR_DEFAULT_ASSIGN.test(s.text)) return true;
  }
  for (const h of parsed.heredocs)
    if (!h.quoted && DIR_DEFAULT_ASSIGN.test(h.text)) return true;
  // Text run by a nested shell, and command substitutions.
  return (
    depth < 3 && innerCommands(parsed).some((t) => touchesDirVars(t, depth + 1))
  );
}

const shellEditReason = shellEdit(
  cmd,
  input.cwd || process.cwd(),
  touchesDirVars(cmd),
);
if (shellEditReason) block(`${shellEditReason}\nComando: ${cmd.slice(0, 300)}`);

// Commits are never made on main.
if (
  /\bgit\s+commit\b/.test(cmd) &&
  (branch === "main" || branch === "master") &&
  !/\bgit\s+(switch|checkout)\b/.test(cmd)
) {
  block("sei su main: crea un branch di lavoro prima di fare commit.");
}

// Database commands that change the local schema belong to the data architect.
if (
  (/\bsupabase\s+(migration\s+new|db\s+reset|db\s+diff|gen\s+types)\b/.test(
    cmd,
  ) ||
    /\bnpm\s+run\s+db:types\b/.test(cmd)) &&
  agent &&
  agent !== "architetto-dati"
) {
  block("migrazioni e tipi del database li gestisce solo l'architetto dati.");
}

// Any other Supabase project reference is forbidden.
for (const m of cmd.matchAll(/\b([a-z]{20})\.supabase\.(co|com)\b/g)) {
  if (m[1] !== ALLOWED_SUPABASE_REF)
    block(
      `riferimento a un progetto Supabase diverso da ${ALLOWED_SUPABASE_REF}.`,
    );
}
if (/jjvnygockahhcrnkfped/.test(cmd))
  block(
    "il progetto Supabase condiviso con PartyNest e NiniPlan è fuori limite.",
  );

process.exit(0);
