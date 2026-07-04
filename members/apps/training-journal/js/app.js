// Northern Rockies Karate-do — Training Journal (PWA)
// Source JSX. Compiled once to app.js (committed); the browser runs app.js, not this.
//
// To rebuild after editing (classic runtime, so it uses the global UMD React and emits
// React.createElement — NOT jsx-runtime imports): install @babel/core, @babel/cli and
// @babel/preset-react in a scratch dir, with a babel.config.json of
//   { "presets": ["@babel/preset-react"],
//     "generatorOpts": { "jsescOption": { "minimal": true } } }
// (the jsescOption keeps kanji/arrows as UTF-8 rather than \uXXXX escapes), then run
// `npx babel <abs>/app.jsx -o <abs>/app.js` from that scratch dir. A bare
// `npx babel app.jsx --presets @babel/preset-react` fails to resolve the preset.
//
// Two journaling styles (Guided / Cards) behind a chooser, in NRKD brand, plus real
// persistence: finished entries are saved with timestamps and shown in a History list.
// Beyond the nightly reflection it also carries learning forward: entries can be tagged
// with a kata (Kata library), a rank + grading checklist tracks the next belt, and a
// "Before practice" review resurfaces past notes. All state lives in localStorage.

const {
  useState,
  useEffect,
  useRef
} = React;
const v = n => `var(--nrkd-${n})`;
const FD = v('font-display'),
  FB = v('font-body'),
  FJ = v('font-jp-display'),
  FM = v('font-mono');

// Resolve crest assets through the (legacy) standalone bundler's window.__resources when
// present, otherwise the project-relative path used by this PWA build.
const asset = (id, path) => window.__resources && window.__resources[id] || path;

// ── persistence ─────────────────────────────────────────────────
const STORE = 'nrkd-journal-v1';
const emptyDraft = () => ({
  mode: 'guided',
  gStep: 0,
  gAnswers: {},
  gMood: '',
  gDiscs: {},
  cAns: {},
  katas: {},
  startedAt: null
});
const isObj = x => x && typeof x === 'object' && !Array.isArray(x);
function loadState() {
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(STORE)) || {};
  } catch (e) {}
  return {
    entries: Array.isArray(saved.entries) ? saved.entries : [],
    draft: {
      ...emptyDraft(),
      ...(saved.draft || {})
    },
    lastBackupAt: saved.lastBackupAt || 0,
    backupSnoozedAt: saved.backupSnoozedAt || 0,
    // rank: belt you currently hold + a promotion log. kataStatus: per-kata
    // self-assessment. grading: per-requirement readiness for the next belt.
    rank: {
      current: null,
      since: 0,
      log: [],
      ...(isObj(saved.rank) ? saved.rank : {})
    },
    kataStatus: isObj(saved.kataStatus) ? saved.kataStatus : {},
    grading: isObj(saved.grading) ? saved.grading : {}
  };
}

// ── backup reminder ─────────────────────────────────────────────
// Entries live only in this browser's localStorage, so nudge for an export once
// enough unbacked-up work piles up: 5+ entries since the last backup, or 30+ days
// since the last backup with anything new. "Later" snoozes the nudge for a week.
const DAY = 24 * 60 * 60 * 1000;
function backupDue(store) {
  const {
    entries,
    lastBackupAt = 0,
    backupSnoozedAt = 0
  } = store;
  const fresh = entries.filter(e => e.savedAt > lastBackupAt).length;
  if (!fresh) return null;
  if (Date.now() - backupSnoozedAt < 7 * DAY) return null;
  const stale = lastBackupAt > 0 && Date.now() - lastBackupAt > 30 * DAY;
  if (fresh < 5 && !stale) return null;
  return {
    fresh,
    lastBackupAt
  };
}

// ── date / stats helpers ────────────────────────────────────────
function fmtStamp(ms) {
  const d = new Date(ms);
  const wd = d.toLocaleDateString(undefined, {
    weekday: 'short'
  }).toUpperCase();
  const mo = d.toLocaleDateString(undefined, {
    month: 'short'
  }).toUpperCase();
  let h = d.getHours();
  const ap = h < 12 ? 'AM' : 'PM';
  h = h % 12 || 12;
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${wd} · ${mo} ${d.getDate()} · ${h}:${mm} ${ap}`;
}
function fmtShort(ms) {
  const d = new Date(ms);
  return d.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric'
  });
}
const dayKey = ms => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
};
function computeStats(entries) {
  const days = new Set(entries.map(e => dayKey(e.savedAt)));
  const at = off => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - off);
    return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  };
  let start;
  if (days.has(at(0))) start = 0;else if (days.has(at(1))) start = 1;else return {
    count: entries.length,
    streak: 0
  };
  let streak = 0;
  for (let off = start; days.has(at(off)); off++) streak++;
  return {
    count: entries.length,
    streak
  };
}
function richStats(entries) {
  const now = new Date();
  const thisMonth = entries.filter(e => {
    const d = new Date(e.savedAt);
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  }).length;
  const byDisc = DISCIPLINES.map(d => ({
    ...d,
    n: entries.filter(e => (e.gDiscs || {})[d.name]).length
  })).filter(d => d.n > 0);
  return {
    thisMonth,
    byDisc
  };
}
const monthLabel = ms => new Date(ms).toLocaleDateString(undefined, {
  month: 'long',
  year: 'numeric'
});
// Every non-empty question/answer pair of an entry, across both modes (a draft keeps
// whatever was written before a style switch). Shared by the entry view and exports.
function entryAnswerSections(e) {
  return [...GUIDED.map((p, i) => ({
    kanji: p.kanji,
    q: p.q,
    a: ((e.gAnswers || {})[i] || '').trim()
  })), ...CARDS.map((p, i) => ({
    kanji: p.kanji,
    q: p.q,
    a: ((e.cAns || {})[i] || '').trim()
  }))].filter(s => s.a);
}

// ── export / import ─────────────────────────────────────────────
function downloadFile(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], {
    type
  }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const stampForFilename = () => new Date().toLocaleDateString('sv'); // local YYYY-MM-DD
// Full re-importable backup — entries plus rank, per-kata status, and grading progress.
function exportJson(store) {
  const {
    entries,
    rank,
    kataStatus,
    grading
  } = store;
  const payload = {
    app: 'nrkd-training-journal',
    version: 2,
    exportedAt: Date.now(),
    entries,
    rank,
    kataStatus,
    grading
  };
  downloadFile(`training-journal-${stampForFilename()}.json`, JSON.stringify(payload, null, 2), 'application/json');
}
function exportMarkdown(entries) {
  const sorted = [...entries].sort((a, b) => a.savedAt - b.savedAt);
  const lines = ['# Training Journal — Northern Rockies Karate-do', ''];
  for (const e of sorted) {
    lines.push(`## ${fmtStamp(e.savedAt)}`);
    const discs = Object.keys(e.gDiscs || {}).filter(k => e.gDiscs[k]);
    const katas = Object.keys(e.katas || {}).filter(k => e.katas[k]);
    if (e.gMood) lines.push(`Felt: ${e.gMood}`);
    if (discs.length) lines.push(`Worked on: ${discs.join(' · ')}`);
    if (katas.length) lines.push(`Kata: ${katas.join(' · ')}`);
    for (const s of entryAnswerSections(e)) lines.push('', `**${s.q}**`, s.a);
    lines.push('');
  }
  downloadFile(`training-journal-${stampForFilename()}.md`, lines.join('\n'), 'text/markdown');
}
// Merge an exported JSON file back in. Entries: existing ids win, new ones added.
// Aux state (v2): grading — existing wins, incoming fills gaps; kataStatus — newer
// updatedAt wins; rank — adopted only if local is unset or incoming is more recent.
// Returns a store patch plus counts. Back-compatible with v1 (a bare entries array).
function parseImport(text, store) {
  const data = JSON.parse(text);
  const incoming = Array.isArray(data) ? data : data.entries || [];
  if (!Array.isArray(incoming)) throw new Error('no entries array');
  const valid = incoming.filter(e => e && typeof e.savedAt === 'number' && e.id);
  const known = new Set(store.entries.map(e => e.id));
  const added = valid.filter(e => !known.has(e.id));
  const patch = {
    entries: [...store.entries, ...added]
  };
  if (!Array.isArray(data)) {
    if (isObj(data.kataStatus)) {
      const ks = {
        ...store.kataStatus
      };
      for (const [k, val] of Object.entries(data.kataStatus)) {
        if (!ks[k] || val && (val.updatedAt || 0) > (ks[k].updatedAt || 0)) ks[k] = val;
      }
      patch.kataStatus = ks;
    }
    if (isObj(data.grading)) patch.grading = {
      ...data.grading,
      ...store.grading
    };
    if (isObj(data.rank) && data.rank.current && (!store.rank.current || (data.rank.since || 0) > (store.rank.since || 0))) {
      patch.rank = {
        current: null,
        since: 0,
        log: [],
        ...data.rank
      };
    }
  }
  return {
    patch,
    added: added.length,
    total: valid.length
  };
}

// A draft (or entry) counts as having content if any answer, mood, or discipline is set —
// across BOTH modes, since a draft keeps whatever was written before a style switch.
function draftHasContent(d) {
  const texts = [...Object.values(d.gAnswers || {}), ...Object.values(d.cAns || {})];
  return texts.some(s => (s || '').trim()) || !!(d.gMood || '').trim() || Object.values(d.gDiscs || {}).some(Boolean);
}

// The "one thing to refine next time" answers (prompt/card 4), newest first — the
// notes that actually feed the next session instead of being write-only. Used on the
// chooser (most recent one) and the review screen (a few).
function lastRefineNotes(entries, n) {
  const sorted = [...entries].sort((a, b) => b.savedAt - a.savedAt);
  const out = [];
  for (const e of sorted) {
    const raw = e.mode === 'cards' ? (e.cAns || {})[3] : (e.gAnswers || {})[3];
    const text = (raw || '').trim();
    if (text) out.push({
      text,
      savedAt: e.savedAt,
      id: e.id
    });
    if (out.length >= n) break;
  }
  return out;
}
const lastRefineNote = entries => lastRefineNotes(entries, 1)[0] || null;
function entryPreview(e) {
  const g = Object.values(e.gAnswers || {}),
    c = Object.values(e.cAns || {});
  const vals = e.mode === 'cards' ? [...c, ...g] : [...g, ...c];
  const first = vals.map(s => (s || '').trim()).find(Boolean);
  if (first) return first;
  if (e.gMood) return `Felt ${e.gMood.toLowerCase()}`;
  return 'Entry saved';
}

// ── curriculum / rank helpers ───────────────────────────────────
// A grading requirement is either a plain string or { name, gloss?, review? }.
const reqName = r => typeof r === 'string' ? r : r.name;
const reqGloss = r => typeof r === 'string' ? '' : r.gloss || '';
const isReview = r => typeof r === 'object' && !!r.review;
const reqId = (to, r) => `${to}::${reqName(r)}`;

// The belt you hold (default White), the one you're testing toward, and its sheet.
function beltIndex(rank) {
  const i = RANKS.indexOf(rank && rank.current || RANKS[0]);
  return i < 0 ? 0 : i;
}
function nextBelt(rank) {
  const i = beltIndex(rank);
  return i < RANKS.length - 1 ? RANKS[i + 1] : null;
}
const gradingFor = belt => SYLLABUS.find(s => s.to === belt) || null;
const kataBelt = name => {
  const k = KATA_LIBRARY.find(x => x.name === name);
  return k ? k.belt : null;
};

// Entries the student tagged with a given kata, newest first.
function notesForKata(entries, name) {
  return entries.filter(e => (e.katas || {})[name]).sort((a, b) => b.savedAt - a.savedAt);
}
// Ready / total for the current grading sheet (review items included).
function gradingProgress(grading, sheet) {
  if (!sheet) return {
    ready: 0,
    total: 0
  };
  const total = sheet.req.length;
  const ready = sheet.req.filter(r => grading[reqId(sheet.to, r)] === 'ready').length;
  return {
    ready,
    total
  };
}
// One older entry (~3 weeks back) to resurface for active recall, not just the latest.
function resurfacedEntry(entries) {
  const now = Date.now();
  const cand = entries.filter(e => now - e.savedAt > 10 * DAY && now - e.savedAt < 120 * DAY && entryPreview(e) !== 'Entry saved');
  if (!cand.length) return null;
  const target = now - 21 * DAY;
  return [...cand].sort((a, b) => Math.abs(a.savedAt - target) - Math.abs(b.savedAt - target))[0];
}

// ── shared atoms ────────────────────────────────────────────────
function Eyebrow({
  kanji,
  children
}) {
  return /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      alignItems: 'center',
      gap: 9,
      marginBottom: 12
    }
  }, kanji && /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: FJ,
      fontWeight: 700,
      fontSize: 16,
      color: v('crest-red'),
      lineHeight: 1
    }
  }, kanji), /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: FB,
      fontWeight: 600,
      fontSize: 11,
      letterSpacing: '0.14em',
      textTransform: 'uppercase',
      color: v('crest-red')
    }
  }, children));
}
function Chip({
  children,
  active,
  onClick,
  kanji
}) {
  return /*#__PURE__*/React.createElement("button", {
    onClick: onClick,
    style: {
      display: 'inline-flex',
      alignItems: 'center',
      gap: 7,
      padding: '9px 14px',
      borderRadius: 9999,
      cursor: 'pointer',
      fontFamily: FB,
      fontSize: 13.5,
      fontWeight: 500,
      whiteSpace: 'nowrap',
      color: active ? v('paper') : v('fg'),
      background: active ? v('crest-red') : v('bg-elevated'),
      border: `1px solid ${active ? v('crest-red') : v('border')}`,
      transition: 'background 120ms, border-color 120ms, color 120ms'
    }
  }, kanji && /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: FJ,
      fontWeight: 700,
      fontSize: 13,
      color: active ? v('paper') : v('crest-red')
    }
  }, kanji), children);
}
function StarterChip({
  children,
  onClick
}) {
  return /*#__PURE__*/React.createElement("button", {
    onClick: onClick,
    style: {
      padding: '7px 12px',
      borderRadius: 9999,
      cursor: 'pointer',
      fontFamily: FB,
      fontSize: 12.5,
      fontWeight: 500,
      color: v('fg-muted'),
      background: 'transparent',
      border: `1px dashed ${v('border-strong')}`,
      whiteSpace: 'nowrap'
    }
  }, children);
}

// Optional kata tags — a scrollable chip row shared by both flows. Tagging an entry
// with a kata is what feeds it into that kata's library page.
function KataTagRow({
  katas,
  onToggle
}) {
  return /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      flexDirection: 'column',
      gap: 8
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: FB,
      fontSize: 10.5,
      fontWeight: 600,
      letterSpacing: '0.12em',
      textTransform: 'uppercase',
      color: v('fg-subtle')
    }
  }, "Which kata?", /*#__PURE__*/React.createElement("span", {
    style: {
      textTransform: 'none',
      letterSpacing: 0,
      fontWeight: 400
    }
  }, " · optional")), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      gap: 7,
      overflowX: 'auto',
      paddingBottom: 2
    }
  }, KATA_NAMES.map(name => /*#__PURE__*/React.createElement(Chip, {
    key: name,
    active: !!katas[name],
    onClick: () => onToggle(name)
  }, name))));
}
function Primary({
  children,
  onClick,
  style
}) {
  const [p, setP] = useState(false);
  return /*#__PURE__*/React.createElement("button", {
    onClick: onClick,
    onMouseDown: () => setP(true),
    onMouseUp: () => setP(false),
    onMouseLeave: () => setP(false),
    style: {
      fontFamily: FB,
      fontWeight: 600,
      fontSize: 15,
      letterSpacing: '0.03em',
      color: v('paper'),
      background: p ? v('crest-red-press') : v('crest-red'),
      border: 'none',
      borderRadius: 4,
      padding: '14px 20px',
      cursor: 'pointer',
      transform: p ? 'scale(0.985)' : 'none',
      transition: 'background 120ms, transform 120ms',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      ...style
    }
  }, children);
}
function Secondary({
  children,
  onClick,
  style
}) {
  return /*#__PURE__*/React.createElement("button", {
    onClick: onClick,
    style: {
      fontFamily: FB,
      fontWeight: 500,
      fontSize: 15,
      color: v('fg'),
      background: 'transparent',
      border: `1px solid ${v('ink-200')}`,
      borderRadius: 4,
      padding: '14px 18px',
      cursor: 'pointer',
      ...style
    }
  }, children);
}
function Journal({
  value,
  onChange,
  placeholder,
  minHeight = 132
}) {
  return /*#__PURE__*/React.createElement("textarea", {
    value: value,
    onChange: e => onChange(e.target.value),
    placeholder: placeholder,
    style: {
      width: '100%',
      minHeight,
      resize: 'none',
      boxSizing: 'border-box',
      fontFamily: FB,
      fontSize: 15.5,
      lineHeight: 1.65,
      color: v('fg'),
      background: v('bg-elevated'),
      border: `1px solid ${v('border')}`,
      borderRadius: 6,
      padding: '14px 15px',
      boxShadow: 'inset 0 1px 2px rgba(26,24,22,0.05)'
    }
  });
}

// Full-screen shell — replaces the old iOS device frame. Sizing/centering in theme.css.
function Shell({
  children
}) {
  return /*#__PURE__*/React.createElement("div", {
    className: "tj-shell"
  }, children);
}

// ── status-bar-safe header ──────────────────────────────────────
function EntryHeader({
  mode,
  setMode,
  onBack,
  startedAt
}) {
  const seg = (id, label) => {
    const on = mode === id;
    return /*#__PURE__*/React.createElement("button", {
      onClick: () => setMode(id),
      style: {
        fontFamily: FB,
        fontWeight: 600,
        fontSize: 12.5,
        letterSpacing: '0.02em',
        padding: '7px 15px',
        borderRadius: 9999,
        cursor: 'pointer',
        border: 'none',
        color: on ? v('paper') : v('fg-muted'),
        background: on ? v('crest-red') : 'transparent',
        transition: 'all 120ms'
      }
    }, label);
  };
  return /*#__PURE__*/React.createElement("div", {
    style: {
      padding: 'calc(env(safe-area-inset-top) + 14px) 16px 12px',
      display: 'flex',
      flexDirection: 'column',
      gap: 12
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between'
    }
  }, /*#__PURE__*/React.createElement("button", {
    onClick: onBack,
    style: {
      background: 'none',
      border: 'none',
      cursor: 'pointer',
      fontFamily: FB,
      fontSize: 22,
      color: v('fg-muted'),
      padding: 4,
      lineHeight: 1
    }
  }, "←"), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      gap: 2,
      background: v('bg-sunken'),
      border: `1px solid ${v('border')}`,
      borderRadius: 9999,
      padding: 3
    }
  }, seg('guided', 'Guided'), seg('cards', 'Cards')), /*#__PURE__*/React.createElement("button", {
    onClick: onBack,
    style: {
      background: 'none',
      border: 'none',
      cursor: 'pointer',
      fontFamily: FB,
      fontSize: 13.5,
      fontWeight: 600,
      color: v('fg-subtle'),
      padding: 4
    }
  }, "Close")), /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: FM,
      fontSize: 11.5,
      fontWeight: 500,
      letterSpacing: '0.08em',
      color: v('fg-subtle'),
      textTransform: 'uppercase'
    }
  }, fmtStamp(startedAt || Date.now())));
}

// ════════════════════════════════════════════════════════════════
// CHOOSER
// ════════════════════════════════════════════════════════════════
function ChoiceCard({
  kanji,
  title,
  tag,
  desc,
  meta,
  onClick
}) {
  const [h, setH] = useState(false);
  return /*#__PURE__*/React.createElement("button", {
    onClick: onClick,
    onMouseEnter: () => setH(true),
    onMouseLeave: () => setH(false),
    style: {
      textAlign: 'left',
      width: '100%',
      cursor: 'pointer',
      display: 'block',
      background: v('bg-elevated'),
      borderRadius: 6,
      padding: '20px 20px 18px',
      border: `1px solid ${h ? v('border-strong') : v('border')}`,
      boxShadow: h ? v('shadow-2') : v('shadow-1'),
      transition: 'box-shadow 200ms, border-color 200ms'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      alignItems: 'flex-start',
      gap: 14
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      width: 46,
      height: 46,
      flexShrink: 0,
      borderRadius: 6,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: v('paper-2'),
      border: `1px solid ${v('border')}`,
      fontFamily: FJ,
      fontWeight: 700,
      fontSize: 24,
      color: v('crest-red')
    }
  }, kanji), /*#__PURE__*/React.createElement("div", {
    style: {
      flex: 1,
      minWidth: 0
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: FD,
      fontWeight: 600,
      fontSize: 22,
      color: v('fg'),
      lineHeight: 1.12
    }
  }, title), /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: FM,
      fontSize: 9.5,
      fontWeight: 500,
      letterSpacing: '0.1em',
      textTransform: 'uppercase',
      color: v('crest-red'),
      marginTop: 6
    }
  }, tag)), /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: FB,
      fontSize: 20,
      color: v('fg-subtle'),
      alignSelf: 'center',
      flexShrink: 0
    }
  }, "→")), /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: FB,
      fontSize: 13.5,
      lineHeight: 1.6,
      color: v('fg-muted'),
      margin: '13px 0 0'
    }
  }, desc), /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: FM,
      fontSize: 11,
      color: v('fg-subtle'),
      marginTop: 11,
      letterSpacing: '0.04em'
    }
  }, meta));
}
function Chooser({
  onPick,
  onHistory,
  stats,
  refine,
  backup,
  onBackup,
  onSnoozeBackup,
  rank,
  onReview,
  onKatas,
  onRank
}) {
  const link = {
    background: 'none',
    border: 'none',
    cursor: 'pointer',
    fontFamily: FB,
    fontSize: 12.5,
    fontWeight: 500,
    color: v('fg-subtle'),
    padding: 0,
    textDecoration: 'underline',
    textUnderlineOffset: 3
  };
  const curBelt = rank && rank.current || null;
  const nxt = nextBelt(rank);
  const rankSub = curBelt ? nxt ? `${curBelt} · toward ${nxt}` : curBelt : 'Set your belt';
  return /*#__PURE__*/React.createElement("div", {
    style: {
      height: '100%',
      background: v('bg'),
      display: 'flex',
      flexDirection: 'column'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      padding: 'calc(env(safe-area-inset-top) + 20px) 22px 0'
    }
  }, /*#__PURE__*/React.createElement("a", {
    href: "../../index.html",
    style: {
      display: 'inline-flex',
      alignItems: 'center',
      gap: 6,
      fontFamily: FB,
      fontSize: 12.5,
      fontWeight: 500,
      color: v('fg-subtle'),
      textDecoration: 'none',
      marginBottom: 16
    }
  }, "← Members area"), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      alignItems: 'center',
      gap: 11
    }
  }, /*#__PURE__*/React.createElement("img", {
    src: asset('crestRed', 'assets/crest-red.gif'),
    alt: "",
    style: {
      width: 30,
      height: 30,
      objectFit: 'contain'
    }
  }), /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: FD,
      fontWeight: 600,
      fontSize: 16,
      color: v('fg'),
      lineHeight: 1.15
    }
  }, "Training Journal", /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: FB,
      fontSize: 10.5,
      color: v('fg-subtle'),
      letterSpacing: '0.04em',
      fontWeight: 400
    }
  }, "Northern Rockies Karate-do")))), /*#__PURE__*/React.createElement("div", {
    style: {
      flex: 1,
      overflow: 'auto',
      padding: '28px 22px 24px'
    }
  }, /*#__PURE__*/React.createElement(Eyebrow, {
    kanji: "稽古"
  }, "Tonight's entry"), /*#__PURE__*/React.createElement("h1", {
    style: {
      fontFamily: FD,
      fontWeight: 600,
      fontSize: 34,
      lineHeight: 1.08,
      letterSpacing: '-0.02em',
      color: v('fg'),
      margin: 0
    }
  }, "How would you like", /*#__PURE__*/React.createElement("br", null), "to reflect tonight?"), /*#__PURE__*/React.createElement("hr", {
    style: {
      border: 0,
      borderTop: `2px solid ${v('crest-red')}`,
      width: 44,
      margin: '16px 0 14px'
    }
  }), /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: FD,
      fontStyle: 'italic',
      fontSize: 17,
      lineHeight: 1.55,
      color: v('fg-muted'),
      margin: '0 0 26px'
    }
  }, "Both keep a record of your training. Choose whichever helps the words come tonight."), backup && /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      alignItems: 'flex-start',
      gap: 12,
      background: v('bg-elevated'),
      border: `1px solid ${v('border')}`,
      borderRadius: 6,
      padding: '13px 15px',
      boxShadow: v('shadow-1'),
      margin: '0 0 18px'
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: FJ,
      fontWeight: 700,
      fontSize: 20,
      color: v('crest-red'),
      lineHeight: 1,
      flexShrink: 0,
      marginTop: 2
    }
  }, "保"), /*#__PURE__*/React.createElement("div", {
    style: {
      minWidth: 0,
      flex: 1
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: FM,
      fontSize: 10,
      fontWeight: 500,
      letterSpacing: '0.1em',
      textTransform: 'uppercase',
      color: v('fg-subtle'),
      marginBottom: 5
    }
  }, "Time to back up"), /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: FB,
      fontSize: 14,
      lineHeight: 1.5,
      color: v('fg'),
      marginBottom: 9
    }
  }, backup.lastBackupAt ? `${backup.fresh} ${backup.fresh === 1 ? 'entry' : 'entries'} since your last backup (${fmtShort(backup.lastBackupAt)}). ` : `Your ${backup.fresh} saved ${backup.fresh === 1 ? 'entry lives' : 'entries live'} only on this device. `, "Export a copy to keep them safe."), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      gap: 16
    }
  }, /*#__PURE__*/React.createElement("button", {
    onClick: onBackup,
    style: {
      ...link,
      fontWeight: 600,
      color: v('crest-red')
    }
  }, "Back up now"), /*#__PURE__*/React.createElement("button", {
    onClick: onSnoozeBackup,
    style: link
  }, "Later")))), refine && /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      alignItems: 'flex-start',
      gap: 12,
      background: v('bg-elevated'),
      border: `1px solid ${v('border')}`,
      borderRadius: 6,
      padding: '13px 15px',
      boxShadow: v('shadow-1'),
      margin: '0 0 18px'
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: FJ,
      fontWeight: 700,
      fontSize: 20,
      color: v('crest-red'),
      lineHeight: 1,
      flexShrink: 0,
      marginTop: 2
    }
  }, "改"), /*#__PURE__*/React.createElement("div", {
    style: {
      minWidth: 0
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: FM,
      fontSize: 10,
      fontWeight: 500,
      letterSpacing: '0.1em',
      textTransform: 'uppercase',
      color: v('fg-subtle'),
      marginBottom: 5
    }
  }, "From ", fmtShort(refine.savedAt), " · to refine"), /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: FB,
      fontSize: 14,
      lineHeight: 1.5,
      color: v('fg'),
      overflow: 'hidden',
      textOverflow: 'ellipsis',
      display: '-webkit-box',
      WebkitLineClamp: 3,
      WebkitBoxOrient: 'vertical'
    }
  }, refine.text))), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      flexDirection: 'column',
      gap: 14
    }
  }, /*#__PURE__*/React.createElement(ChoiceCard, {
    kanji: "導",
    title: "Guided practice",
    tag: "Recommended to start",
    desc: "A few gentle questions, one at a time — with suggested ways to begin each sentence. Built to make the habit easy when a blank page feels hard.",
    meta: "~3 min · 4 prompts",
    onClick: () => onPick('guided')
  }), /*#__PURE__*/React.createElement(ChoiceCard, {
    kanji: "心",
    title: "Prompt cards",
    tag: "When reflection comes naturally",
    desc: "Answer in any order, in your own words. Less scaffolding, more freedom — for nights when you already know what to write.",
    meta: "~2 min · answer any",
    onClick: () => onPick('cards')
  })), stats.count > 0 ? /*#__PURE__*/React.createElement("button", {
    onClick: onHistory,
    style: {
      marginTop: 20,
      width: '100%',
      cursor: 'pointer',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      background: 'transparent',
      border: `1px solid ${v('border')}`,
      borderRadius: 6,
      padding: '14px 16px',
      fontFamily: FB
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'flex-start',
      gap: 2
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      fontSize: 14,
      fontWeight: 600,
      color: v('fg')
    }
  }, "Past entries"), /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: FM,
      fontSize: 11,
      color: v('fg-subtle'),
      letterSpacing: '0.04em'
    }
  }, stats.count, " ", stats.count === 1 ? 'night' : 'nights', " logged", stats.streak > 1 ? ` · ${stats.streak}-night streak` : '')), /*#__PURE__*/React.createElement("span", {
    style: {
      fontSize: 18,
      color: v('fg-subtle')
    }
  }, "→")) : /*#__PURE__*/React.createElement("div", {
    style: {
      marginTop: 20,
      width: '100%',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      background: 'transparent',
      border: `1px dashed ${v('border-strong')}`,
      borderRadius: 6,
      padding: '14px 16px'
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'flex-start',
      gap: 2
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: FB,
      fontSize: 14,
      fontWeight: 600,
      color: v('fg-muted')
    }
  }, "Past entries"), /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: FM,
      fontSize: 11,
      color: v('fg-subtle'),
      letterSpacing: '0.04em'
    }
  }, "Your saved nights will appear here"))), /*#__PURE__*/React.createElement("div", {
    style: {
      marginTop: 16,
      display: 'flex',
      flexDirection: 'column',
      gap: 10
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: FB,
      fontSize: 10.5,
      fontWeight: 600,
      letterSpacing: '0.12em',
      textTransform: 'uppercase',
      color: v('fg-subtle'),
      marginBottom: 2
    }
  }, "Between sessions"), /*#__PURE__*/React.createElement(RowLink, {
    kanji: "気",
    title: "Before practice",
    sub: "Review what to carry onto the mat",
    onClick: onReview
  }), /*#__PURE__*/React.createElement(RowLink, {
    kanji: "型",
    title: "Kata library",
    sub: "Your notes on each form",
    onClick: onKatas
  }), /*#__PURE__*/React.createElement(RowLink, {
    kanji: "道",
    title: "Rank & grading",
    sub: rankSub,
    onClick: onRank
  })), /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: FB,
      fontSize: 12,
      color: v('fg-subtle'),
      textAlign: 'center',
      marginTop: 22,
      lineHeight: 1.5
    }
  }, "You can switch styles anytime — no entry is ever lost.")));
}

// ════════════════════════════════════════════════════════════════
// GUIDED FLOW
// ════════════════════════════════════════════════════════════════
// ── dojo configuration — edit these lists to match your dojo's curriculum ──
// The club's belt order (source: classes.html) — everyone starts at White.
const RANKS = ['White', 'White/Black Stripe', 'Yellow', 'Orange', 'Green', 'Green/Black Stripe', 'Blue', 'Brown', 'Brown/Black Stripe', 'Black'];

// The katas/forms you can tag entries with and browse in the library are derived from
// SYLLABUS (see KATA_LIBRARY, defined just after it) — one entry per grading item, at
// the belt that first introduces it.

const MOODS = ['Sharp', 'Steady', 'Heavy', 'Drained', 'Fired up'];
const DISCIPLINES = [{
  k: '型',
  name: 'Kata'
}, {
  k: '組手',
  name: 'Kumite'
}, {
  k: '分解',
  name: 'Bunkai'
}, {
  k: '古武道',
  name: 'Kobudo'
}];

// Grading requirements per belt transition — `to` is the belt being tested for.
// Transcribed from the club's grading sheet (KataOnlyGradingRequirements.txt); a req
// is a string, or { name, gloss } for a translation, or { name, review:true } for a
// carried-forward re-test. Edit here (and recompile) if the dojo revises requirements.
const SYLLABUS = [{
  to: 'White/Black Stripe',
  req: [{
    name: 'Kihon Dosa Ichi',
    gloss: 'Basic Movements 1'
  }, {
    name: 'Kihon Dosa Ni',
    gloss: 'Basic Movements 2'
  }, {
    name: 'Sei Ken No Migi / Hidari',
    gloss: 'punches right and left'
  }, {
    name: 'Zenshin Kotai',
    gloss: 'move forward and back'
  }, {
    name: 'Empi No Kata',
    gloss: 'elbow strike form'
  }]
}, {
  to: 'Yellow',
  req: [{
    name: 'Kihon Kata Ichi',
    gloss: 'Basic Kata 1'
  }, 'Shi Ho Wari', 'Shime No Kata', {
    name: 'Ni Ju Shichi Te Waza',
    gloss: '27 hand techniques'
  }, 'Te Hodoki 1–3']
}, {
  to: 'Orange',
  req: [{
    name: 'Kihon Dosa San',
    gloss: 'Basic Movements 3'
  }, {
    name: 'Kihon Kata Ni',
    gloss: 'Basic Kata 2'
  }, {
    name: 'Shi Ho Hai',
    gloss: 'tribute to the four directions'
  }, {
    name: 'Ni Sei Shi Dai',
    gloss: '24 greater'
  }, 'Ni Sei Shi Bunkai 1–6', 'Tai Sabaki as a kata', 'Bo Kihon Ichi', {
    name: 'Shi Ho Wari',
    gloss: 'with shift'
  }]
}, {
  to: 'Green',
  req: [{
    name: 'Kihon Dosa Yon',
    gloss: 'Basic Form 4'
  }, {
    name: 'Kihon Kata San',
    gloss: 'Basic Kata 3'
  }, 'Tai Sabaki with a partner as bunkai', 'Rohai Sho', 'Ni Sei Shi Bunkai 7–11', 'Shi Ho Hai kata with Bo']
}, {
  to: 'Green/Black Stripe',
  req: ['Seisan', 'Sequence of Bassai', 'Ni Sei Shi Bunkai 1–11', 'Te Hodoki No Waza 1–7', 'Bo Kihon Ni', {
    name: 'Kihon Kata San',
    review: true
  }, {
    name: 'Rohai Sho',
    review: true
  }]
}, {
  to: 'Blue',
  req: ['Bassai', 'Rohai Dai', 'Ni Sei Shi Bunkai left side', {
    name: 'Bo Kihon Ni',
    review: true
  }, {
    name: 'Kihon Kata San',
    review: true
  }, {
    name: 'Seisan',
    review: true
  }]
}, {
  to: 'Brown',
  req: ['Sakagawa No Kon', 'Shushi No Sho', 'Hen Shu Ho 1–5', {
    name: 'Kihon Dosa San',
    gloss: 'with speed'
  }, {
    name: 'Kihon Dosa Yon',
    gloss: 'with speed'
  }, {
    name: 'Sanshiryu',
    gloss: 'sequence of'
  }, {
    name: 'Rohai Dai',
    review: true
  }, {
    name: 'Bassai',
    review: true
  }]
}, {
  to: 'Brown/Black Stripe',
  req: ['Sanshiryu', 'Chinto', 'Sakagawa No Kon', 'Bassai', 'Hen Shu Ho 5–10']
}, {
  to: 'Black',
  req: ['Chinto', 'Bassai', 'Sakagawa No Kon', 'Hen Shu Ho 1–10', 'Kihon Kata San']
}];

// Every distinct grading item, at the belt that first introduces it. Later re-tests and
// `review:true` carry-forwards fold into that first appearance (dedup is by exact name,
// so distinct phrasings like "Sequence of Bassai" vs "Bassai" remain separate entries).
// Derived from SYLLABUS so the library, entry tags, and grading checklist always agree.
const KATA_LIBRARY = (() => {
  const seen = new Map();
  for (const s of SYLLABUS) {
    for (const r of s.req) {
      const name = reqName(r);
      if (!seen.has(name)) seen.set(name, {
        name,
        belt: s.to,
        gloss: reqGloss(r)
      });
    }
  }
  return [...seen.values()];
})();
const KATA_NAMES = KATA_LIBRARY.map(k => k.name);

// `q` is the canonical wording (used for saved-entry labels and exports); `alts` are
// same-meaning rephrasings rotated daily so the questions don't wear a groove.
const GUIDED = [{
  kanji: '気',
  eyebrow: 'Prompt 1 of 4',
  q: "How did tonight's training feel?",
  alts: ['Where was your head tonight?', 'How is the body after tonight?'],
  help: 'No right answer — a few honest words on your energy, focus, and body.',
  kind: 'mood',
  ph: 'My body felt…',
  starters: ['My energy was…', 'It clicked when…', 'I struggled with…']
}, {
  kanji: '型',
  eyebrow: 'Prompt 2 of 4',
  q: 'What did you work on?',
  alts: ['What filled tonight\'s class?', 'What did Sensei have you drill?'],
  help: 'Tap what you trained, then note one specific thing you drilled.',
  kind: 'disc',
  ph: 'Tonight we drilled…',
  starters: ['We focused on…', 'Sensei corrected…', 'New to me was…']
}, {
  kanji: '心',
  eyebrow: 'Prompt 3 of 4',
  q: 'How did the new skill feel?',
  alts: ['What felt different in your body tonight?', 'Where did technique meet feeling tonight?'],
  help: 'Describe the feeling, not just the technique — that is what you will remember.',
  kind: 'text',
  ph: 'At first it felt… and then…',
  starters: ['Awkward when…', 'It clicked when…', 'My timing was…']
}, {
  kanji: '改',
  eyebrow: 'Prompt 4 of 4',
  q: 'One thing to refine next time.',
  alts: ['What will you sharpen next class?', 'What deserves ten more minutes next time?'],
  help: 'Small and specific beats big and vague. Future you will thank present you.',
  kind: 'text',
  ph: 'Next class I want to…',
  starters: ['Keep my…', 'Slow down on…', 'Ask Sensei about…']
}];

// Stable within a day, varies across days: day 1 shows canonical, then rotates alts.
function promptWording(p) {
  const day = Math.floor(Date.now() / 86400000);
  const pool = [p.q, ...(p.alts || [])];
  return pool[day % pool.length];
}
function GuidedFlow({
  data,
  set,
  onBack,
  onSave,
  mode,
  setMode
}) {
  const step = data.gStep || 0;
  const cur = GUIDED[step];
  const answers = data.gAnswers || {};
  const mood = data.gMood || '';
  const discs = data.gDiscs || {};
  const append = frag => {
    const prev = answers[step] || '';
    const next = prev && !prev.endsWith(' ') ? prev + ' ' + frag + ' ' : prev + frag + ' ';
    set({
      gAnswers: {
        ...answers,
        [step]: next
      }
    });
  };
  return /*#__PURE__*/React.createElement("div", {
    style: {
      height: '100%',
      background: v('bg'),
      display: 'flex',
      flexDirection: 'column'
    }
  }, /*#__PURE__*/React.createElement(EntryHeader, {
    mode: mode,
    setMode: setMode,
    onBack: onBack,
    startedAt: data.startedAt
  }), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      gap: 5,
      padding: '4px 16px 0'
    }
  }, GUIDED.map((_, i) => /*#__PURE__*/React.createElement("div", {
    key: i,
    style: {
      flex: 1,
      height: 3,
      borderRadius: 3,
      background: i <= step ? v('crest-red') : v('ink-200')
    }
  }))), /*#__PURE__*/React.createElement("div", {
    style: {
      flex: 1,
      overflow: 'auto',
      padding: '24px 22px 8px'
    }
  }, /*#__PURE__*/React.createElement(Eyebrow, {
    kanji: cur.kanji
  }, cur.eyebrow), /*#__PURE__*/React.createElement("h2", {
    style: {
      fontFamily: FD,
      fontWeight: 600,
      fontSize: 28,
      lineHeight: 1.14,
      letterSpacing: '-0.02em',
      color: v('fg'),
      margin: 0,
      minHeight: 64,
      textWrap: 'balance'
    }
  }, promptWording(cur)), /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: FB,
      fontSize: 13.5,
      lineHeight: 1.55,
      color: v('fg-muted'),
      margin: '12px 0 20px'
    }
  }, cur.help), cur.kind === 'mood' && /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      flexWrap: 'wrap',
      gap: 8,
      marginBottom: 18
    }
  }, MOODS.map(m => /*#__PURE__*/React.createElement(Chip, {
    key: m,
    active: mood === m,
    onClick: () => set({
      gMood: mood === m ? '' : m
    })
  }, m))), cur.kind === 'disc' && /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      flexDirection: 'column',
      gap: 14,
      marginBottom: 18
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      flexWrap: 'wrap',
      gap: 8
    }
  }, DISCIPLINES.map(d => /*#__PURE__*/React.createElement(Chip, {
    key: d.name,
    kanji: d.k,
    active: !!discs[d.name],
    onClick: () => set({
      gDiscs: {
        ...discs,
        [d.name]: !discs[d.name]
      }
    })
  }, d.name))), /*#__PURE__*/React.createElement(KataTagRow, {
    katas: data.katas || {},
    onToggle: name => set({
      katas: {
        ...(data.katas || {}),
        [name]: !(data.katas || {})[name]
      }
    })
  })), /*#__PURE__*/React.createElement(Journal, {
    value: answers[step] || '',
    onChange: val => set({
      gAnswers: {
        ...answers,
        [step]: val
      }
    }),
    placeholder: cur.ph
  }), /*#__PURE__*/React.createElement("div", {
    style: {
      marginTop: 16
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: FB,
      fontSize: 10.5,
      fontWeight: 600,
      letterSpacing: '0.12em',
      textTransform: 'uppercase',
      color: v('fg-subtle'),
      marginBottom: 10
    }
  }, "Need a nudge? Tap to begin a line"), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      flexWrap: 'wrap',
      gap: 8
    }
  }, cur.starters.map(s => /*#__PURE__*/React.createElement(StarterChip, {
    key: s,
    onClick: () => append(s)
  }, s))))), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      gap: 10,
      padding: '12px 22px calc(env(safe-area-inset-bottom) + 14px)'
    }
  }, step > 0 && /*#__PURE__*/React.createElement(Secondary, {
    onClick: () => set({
      gStep: step - 1
    }),
    style: {
      flex: '0 0 auto'
    }
  }, "Back"), (() => {
    const isLast = step === GUIDED.length - 1;
    const canSave = draftHasContent(data);
    return /*#__PURE__*/React.createElement(Primary, {
      style: {
        flex: 1,
        ...(isLast && !canSave ? {
          opacity: 0.45,
          pointerEvents: 'none'
        } : {})
      },
      onClick: () => !isLast ? set({
        gStep: step + 1
      }) : onSave()
    }, !isLast ? /*#__PURE__*/React.createElement(React.Fragment, null, "Continue ", /*#__PURE__*/React.createElement("span", {
      style: {
        fontSize: 17
      }
    }, "→")) : canSave ? 'Save entry' : 'Write something to save');
  })()));
}

// ════════════════════════════════════════════════════════════════
// CARDS FLOW
// ════════════════════════════════════════════════════════════════
const CARDS = [{
  kanji: '型',
  q: 'What did you work on?',
  chips: ['Seisan kata', 'Light kumite', 'Bunkai drills', 'Bo basics']
}, {
  kanji: '心',
  q: 'How did the new skill feel?',
  chips: ['Awkward at first', 'Surprisingly natural', 'Still forcing it']
}, {
  kanji: '分解',
  q: 'Where will this fit in your kata?',
  chips: ['Seisan', 'Bassai', 'Ni Sei Shi', 'Not sure yet']
}, {
  kanji: '改',
  q: 'One thing to refine next time.',
  chips: ['Back heel down', 'Slower turns', 'Breathe on impact']
}];
function CardsFlow({
  data,
  set,
  onBack,
  onSave,
  mode,
  setMode
}) {
  const ans = data.cAns || {};
  // Any card can be opened in any order; one textarea at a time. Starts on the
  // first unanswered card, and saving auto-advances to the next unanswered one.
  const firstUnanswered = CARDS.findIndex((_, i) => !ans[i]);
  const [openIdx, setOpenIdx] = useState(firstUnanswered === -1 ? null : firstUnanswered);
  const answeredCount = Object.values(ans).filter(Boolean).length;
  const allDone = answeredCount === CARDS.length;
  const canFinish = answeredCount >= 1;
  const answer = (i, text) => {
    set({
      cAns: {
        ...ans,
        [i]: text
      }
    });
    const next = CARDS.findIndex((_, j) => j !== i && !ans[j]);
    setOpenIdx(next === -1 ? null : next);
  };
  return /*#__PURE__*/React.createElement("div", {
    style: {
      height: '100%',
      background: v('bg'),
      display: 'flex',
      flexDirection: 'column'
    }
  }, /*#__PURE__*/React.createElement(EntryHeader, {
    mode: mode,
    setMode: setMode,
    onBack: onBack,
    startedAt: data.startedAt
  }), /*#__PURE__*/React.createElement("div", {
    style: {
      padding: '4px 22px 0'
    }
  }, /*#__PURE__*/React.createElement(Eyebrow, {
    kanji: "稽古"
  }, "Let's reflect together"), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      alignItems: 'center',
      gap: 11
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      flex: 1,
      height: 5,
      borderRadius: 4,
      background: v('ink-200'),
      overflow: 'hidden'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      width: `${answeredCount / CARDS.length * 100}%`,
      height: '100%',
      background: v('crest-red'),
      transition: 'width 240ms'
    }
  })), /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: FM,
      fontSize: 11.5,
      fontWeight: 500,
      color: v('fg-muted')
    }
  }, answeredCount, " of ", CARDS.length))), /*#__PURE__*/React.createElement("div", {
    style: {
      padding: '12px 22px 0',
      display: 'flex',
      flexDirection: 'column',
      gap: 8
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      gap: 7,
      overflowX: 'auto',
      paddingBottom: 2
    }
  }, MOODS.map(m => /*#__PURE__*/React.createElement(Chip, {
    key: m,
    active: (data.gMood || '') === m,
    onClick: () => set({
      gMood: (data.gMood || '') === m ? '' : m
    })
  }, m))), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      gap: 7,
      overflowX: 'auto',
      paddingBottom: 2
    }
  }, DISCIPLINES.map(d => /*#__PURE__*/React.createElement(Chip, {
    key: d.name,
    kanji: d.k,
    active: !!(data.gDiscs || {})[d.name],
    onClick: () => set({
      gDiscs: {
        ...(data.gDiscs || {}),
        [d.name]: !(data.gDiscs || {})[d.name]
      }
    })
  }, d.name))), /*#__PURE__*/React.createElement(KataTagRow, {
    katas: data.katas || {},
    onToggle: name => set({
      katas: {
        ...(data.katas || {}),
        [name]: !(data.katas || {})[name]
      }
    })
  })), /*#__PURE__*/React.createElement("div", {
    style: {
      flex: 1,
      overflow: 'auto',
      padding: '14px 22px 8px',
      display: 'flex',
      flexDirection: 'column',
      gap: 11
    }
  }, CARDS.map((c, i) => {
    // The open card gets the editor, seeded with any existing answer (Edit keeps the text).
    if (i === openIdx) {
      return /*#__PURE__*/React.createElement(ActiveCard, {
        key: `open-${i}`,
        card: c,
        initialText: ans[i] || '',
        onAnswer: t => answer(i, t),
        onCancel: () => setOpenIdx(null)
      });
    }
    if (ans[i]) return /*#__PURE__*/React.createElement(AnsweredCard, {
      key: i,
      card: c,
      text: ans[i],
      onEdit: () => setOpenIdx(i)
    });
    return /*#__PURE__*/React.createElement("button", {
      key: i,
      onClick: () => setOpenIdx(i),
      style: {
        display: 'flex',
        alignItems: 'center',
        gap: 11,
        padding: '14px 16px',
        borderRadius: 6,
        border: `1px dashed ${v('border-strong')}`,
        background: 'transparent',
        cursor: 'pointer',
        textAlign: 'left',
        width: '100%'
      }
    }, /*#__PURE__*/React.createElement("span", {
      style: {
        fontFamily: FJ,
        fontWeight: 700,
        fontSize: 15,
        color: v('fg-subtle')
      }
    }, c.kanji), /*#__PURE__*/React.createElement("span", {
      style: {
        flex: 1,
        fontFamily: FB,
        fontWeight: 500,
        fontSize: 14,
        color: v('fg-muted')
      }
    }, c.q), /*#__PURE__*/React.createElement("span", {
      style: {
        fontFamily: FM,
        fontSize: 10,
        color: v('crest-red'),
        letterSpacing: '0.08em'
      }
    }, "ANSWER"));
  })), /*#__PURE__*/React.createElement("div", {
    style: {
      padding: '12px 22px calc(env(safe-area-inset-bottom) + 14px)'
    }
  }, /*#__PURE__*/React.createElement(Primary, {
    style: {
      width: '100%',
      opacity: canFinish ? 1 : 0.45,
      pointerEvents: canFinish ? 'auto' : 'none'
    },
    onClick: onSave
  }, !canFinish ? 'Answer a card to finish' : allDone ? 'Finish entry' : `Finish entry · ${answeredCount} of ${CARDS.length}`)));
}
function AnsweredCard({
  card,
  text,
  onEdit
}) {
  return /*#__PURE__*/React.createElement("div", {
    style: {
      background: v('bg-elevated'),
      border: `1px solid ${v('border')}`,
      borderRadius: 6,
      padding: '13px 16px',
      boxShadow: v('shadow-1')
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 6
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      alignItems: 'center',
      gap: 8
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      width: 18,
      height: 18,
      borderRadius: 9999,
      background: v('crest-red'),
      color: v('paper'),
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      fontSize: 11,
      flexShrink: 0
    }
  }, "✓"), /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: FB,
      fontWeight: 600,
      fontSize: 13,
      color: v('fg-muted')
    }
  }, card.q)), /*#__PURE__*/React.createElement("button", {
    onClick: onEdit,
    style: {
      background: 'none',
      border: 'none',
      cursor: 'pointer',
      fontFamily: FB,
      fontSize: 12,
      color: v('fg-subtle')
    }
  }, "Edit")), /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: FB,
      fontSize: 14.5,
      lineHeight: 1.55,
      color: v('fg'),
      paddingLeft: 26
    }
  }, text));
}
function ActiveCard({
  card,
  onAnswer,
  onCancel,
  initialText = ''
}) {
  const [text, setText] = useState(initialText);
  return /*#__PURE__*/React.createElement("div", {
    style: {
      background: v('bg-elevated'),
      border: `1.5px solid ${v('crest-red')}`,
      borderRadius: 6,
      padding: '16px 16px 14px',
      boxShadow: v('shadow-2')
    }
  }, /*#__PURE__*/React.createElement(Eyebrow, {
    kanji: card.kanji
  }, "Your turn"), /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: FD,
      fontWeight: 600,
      fontSize: 21,
      lineHeight: 1.15,
      letterSpacing: '-0.01em',
      color: v('fg'),
      marginBottom: 13
    }
  }, card.q), /*#__PURE__*/React.createElement("textarea", {
    value: text,
    onChange: e => setText(e.target.value),
    placeholder: "In your own words…",
    style: {
      width: '100%',
      minHeight: 60,
      resize: 'none',
      boxSizing: 'border-box',
      fontFamily: FB,
      fontSize: 15,
      lineHeight: 1.55,
      color: v('fg'),
      background: v('bg'),
      border: `1px solid ${v('border')}`,
      borderRadius: 6,
      padding: '11px 13px'
    }
  }), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      flexWrap: 'wrap',
      gap: 7,
      margin: '12px 0 14px'
    }
  }, card.chips.map(ch => /*#__PURE__*/React.createElement(StarterChip, {
    key: ch,
    onClick: () => setText(t => t ? t + ', ' + ch.toLowerCase() : ch)
  }, ch))), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      gap: 10,
      alignItems: 'center'
    }
  }, /*#__PURE__*/React.createElement(Primary, {
    style: {
      flex: 1,
      opacity: text.trim() ? 1 : 0.45,
      pointerEvents: text.trim() ? 'auto' : 'none'
    },
    onClick: () => onAnswer(text.trim())
  }, "Save answer"), onCancel && /*#__PURE__*/React.createElement("button", {
    onClick: onCancel,
    style: {
      background: 'none',
      border: 'none',
      cursor: 'pointer',
      fontFamily: FB,
      fontSize: 13.5,
      fontWeight: 500,
      color: v('fg-subtle'),
      padding: '10px 6px'
    }
  }, "Cancel")));
}

// ════════════════════════════════════════════════════════════════
// HISTORY + ENTRY VIEW
// ════════════════════════════════════════════════════════════════
function History({
  entries,
  stats,
  onBack,
  onOpen,
  onImportText,
  onExportJson
}) {
  const [disc, setDisc] = useState('All');
  const [note, setNote] = useState('');
  const fileRef = useRef(null);
  const rich = richStats(entries);
  const filtered = disc === 'All' ? entries : entries.filter(e => (e.gDiscs || {})[disc]);
  const sorted = [...filtered].sort((a, b) => b.savedAt - a.savedAt);
  const groups = [];
  for (const e of sorted) {
    const label = monthLabel(e.savedAt);
    if (!groups.length || groups[groups.length - 1].label !== label) groups.push({
      label,
      items: []
    });
    groups[groups.length - 1].items.push(e);
  }
  const onFile = ev => {
    const f = ev.target.files && ev.target.files[0];
    ev.target.value = '';
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const r = onImportText(reader.result);
        setNote(`Imported ${r.added} new ${r.added === 1 ? 'entry' : 'entries'} (${r.total} in file)`);
      } catch (e) {
        setNote('Import failed — not a journal export file');
      }
    };
    reader.readAsText(f);
  };
  const tiny = {
    background: 'none',
    border: 'none',
    cursor: 'pointer',
    fontFamily: FB,
    fontSize: 12.5,
    fontWeight: 500,
    color: v('fg-subtle'),
    padding: 0,
    textDecoration: 'underline',
    textUnderlineOffset: 3
  };
  return /*#__PURE__*/React.createElement("div", {
    style: {
      height: '100%',
      background: v('bg'),
      display: 'flex',
      flexDirection: 'column'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      padding: 'calc(env(safe-area-inset-top) + 14px) 22px 0'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between'
    }
  }, /*#__PURE__*/React.createElement("button", {
    onClick: onBack,
    style: {
      background: 'none',
      border: 'none',
      cursor: 'pointer',
      fontFamily: FB,
      fontSize: 22,
      color: v('fg-muted'),
      padding: 4,
      lineHeight: 1
    }
  }, "←"), /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: FM,
      fontSize: 11.5,
      fontWeight: 500,
      letterSpacing: '0.08em',
      color: v('fg-subtle'),
      textTransform: 'uppercase'
    }
  }, stats.count, " ", stats.count === 1 ? 'night' : 'nights', stats.streak > 1 ? ` · ${stats.streak} streak` : '')), /*#__PURE__*/React.createElement("h2", {
    style: {
      fontFamily: FD,
      fontWeight: 600,
      fontSize: 30,
      lineHeight: 1.1,
      letterSpacing: '-0.02em',
      color: v('fg'),
      margin: '14px 0 0'
    }
  }, "Past entries"), /*#__PURE__*/React.createElement("hr", {
    style: {
      border: 0,
      borderTop: `2px solid ${v('crest-red')}`,
      width: 44,
      margin: '14px 0 12px'
    }
  }), stats.count > 0 && /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: FM,
      fontSize: 11,
      color: v('fg-subtle'),
      letterSpacing: '0.04em',
      display: 'flex',
      flexWrap: 'wrap',
      gap: '4px 14px',
      marginBottom: 12
    }
  }, /*#__PURE__*/React.createElement("span", null, rich.thisMonth, " this month"), rich.byDisc.map(d => /*#__PURE__*/React.createElement("span", {
    key: d.name
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      color: v('crest-red')
    }
  }, d.k), " ", d.name, " ", d.n))), stats.count > 0 && /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      gap: 7,
      overflowX: 'auto',
      paddingBottom: 12
    }
  }, /*#__PURE__*/React.createElement(Chip, {
    active: disc === 'All',
    onClick: () => setDisc('All')
  }, "All"), DISCIPLINES.map(d => /*#__PURE__*/React.createElement(Chip, {
    key: d.name,
    kanji: d.k,
    active: disc === d.name,
    onClick: () => setDisc(d.name)
  }, d.name)))), /*#__PURE__*/React.createElement("div", {
    style: {
      flex: 1,
      overflow: 'auto',
      padding: '2px 22px 14px',
      display: 'flex',
      flexDirection: 'column',
      gap: 10
    }
  }, groups.map(g => /*#__PURE__*/React.createElement("div", {
    key: g.label,
    style: {
      display: 'flex',
      flexDirection: 'column',
      gap: 10
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: FM,
      fontSize: 10.5,
      fontWeight: 500,
      letterSpacing: '0.12em',
      textTransform: 'uppercase',
      color: v('fg-subtle'),
      margin: '8px 0 0'
    }
  }, g.label), g.items.map(e => /*#__PURE__*/React.createElement("button", {
    key: e.id,
    onClick: () => onOpen(e.id),
    style: {
      textAlign: 'left',
      cursor: 'pointer',
      background: v('bg-elevated'),
      border: `1px solid ${v('border')}`,
      borderRadius: 6,
      padding: '13px 16px',
      boxShadow: v('shadow-1')
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 6
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: FM,
      fontSize: 11,
      fontWeight: 500,
      letterSpacing: '0.06em',
      textTransform: 'uppercase',
      color: v('crest-red')
    }
  }, fmtShort(e.savedAt)), /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: FB,
      fontSize: 10.5,
      fontWeight: 600,
      letterSpacing: '0.04em',
      textTransform: 'uppercase',
      color: v('fg-subtle')
    }
  }, e.mode === 'cards' ? 'Cards' : 'Guided')), /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: FB,
      fontSize: 14,
      lineHeight: 1.5,
      color: v('fg'),
      overflow: 'hidden',
      textOverflow: 'ellipsis',
      display: '-webkit-box',
      WebkitLineClamp: 2,
      WebkitBoxOrient: 'vertical'
    }
  }, entryPreview(e)))))), sorted.length === 0 && disc !== 'All' && /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: FB,
      fontSize: 13.5,
      color: v('fg-subtle'),
      marginTop: 12
    }
  }, "No ", disc, " nights logged yet.")), /*#__PURE__*/React.createElement("div", {
    style: {
      padding: '10px 22px calc(env(safe-area-inset-bottom) + 14px)',
      borderTop: `1px solid ${v('border')}`,
      display: 'flex',
      flexDirection: 'column',
      gap: 7
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      gap: 18
    }
  }, /*#__PURE__*/React.createElement("button", {
    style: tiny,
    onClick: onExportJson
  }, "Export backup"), /*#__PURE__*/React.createElement("button", {
    style: tiny,
    onClick: () => exportMarkdown(entries)
  }, "Export as text"), /*#__PURE__*/React.createElement("button", {
    style: tiny,
    onClick: () => fileRef.current && fileRef.current.click()
  }, "Import backup")), note && /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: FM,
      fontSize: 11,
      color: v('fg-muted'),
      letterSpacing: '0.03em'
    }
  }, note), /*#__PURE__*/React.createElement("input", {
    ref: fileRef,
    type: "file",
    accept: ".json,application/json",
    onChange: onFile,
    style: {
      display: 'none'
    }
  })));
}
function EntryView({
  entry,
  onBack,
  onDelete,
  onEdit,
  editNeedsConfirm
}) {
  const [confirming, setConfirming] = useState(null); // null | 'delete' | 'edit'
  const discs = Object.keys(entry.gDiscs || {}).filter(k => entry.gDiscs[k]);
  const katas = Object.keys(entry.katas || {}).filter(k => entry.katas[k]);
  const sections = entryAnswerSections(entry);
  const plain = {
    background: 'none',
    border: 'none',
    cursor: 'pointer',
    fontFamily: FB,
    fontSize: 13,
    fontWeight: 500,
    color: v('fg-subtle'),
    padding: 4
  };
  const danger = {
    ...plain,
    fontWeight: 600,
    color: v('crest-red')
  };
  return /*#__PURE__*/React.createElement("div", {
    style: {
      height: '100%',
      background: v('bg'),
      display: 'flex',
      flexDirection: 'column'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      padding: 'calc(env(safe-area-inset-top) + 14px) 22px 12px'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between'
    }
  }, /*#__PURE__*/React.createElement("button", {
    onClick: onBack,
    style: {
      ...plain,
      fontSize: 22,
      color: v('fg-muted'),
      lineHeight: 1
    }
  }, "←"), confirming === 'delete' ? /*#__PURE__*/React.createElement("span", {
    style: {
      display: 'flex',
      alignItems: 'center',
      gap: 14
    }
  }, /*#__PURE__*/React.createElement("button", {
    onClick: () => setConfirming(null),
    style: plain
  }, "Keep"), /*#__PURE__*/React.createElement("button", {
    onClick: onDelete,
    style: danger
  }, "Delete permanently")) : confirming === 'edit' ? /*#__PURE__*/React.createElement("span", {
    style: {
      display: 'flex',
      alignItems: 'center',
      gap: 14
    }
  }, /*#__PURE__*/React.createElement("button", {
    onClick: () => setConfirming(null),
    style: plain
  }, "Cancel"), /*#__PURE__*/React.createElement("button", {
    onClick: onEdit,
    style: danger
  }, "Replace draft & edit")) : /*#__PURE__*/React.createElement("span", {
    style: {
      display: 'flex',
      alignItems: 'center',
      gap: 14
    }
  }, /*#__PURE__*/React.createElement("button", {
    onClick: () => editNeedsConfirm ? setConfirming('edit') : onEdit(),
    style: plain
  }, "Edit"), /*#__PURE__*/React.createElement("button", {
    onClick: () => setConfirming('delete'),
    style: plain
  }, "Delete"))), /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: FM,
      fontSize: 11.5,
      fontWeight: 500,
      letterSpacing: '0.08em',
      color: v('fg-subtle'),
      textTransform: 'uppercase',
      marginTop: 10
    }
  }, fmtStamp(entry.savedAt), entry.editedAt ? ' · edited' : '')), /*#__PURE__*/React.createElement("div", {
    style: {
      flex: 1,
      overflow: 'auto',
      padding: '8px 22px calc(env(safe-area-inset-bottom) + 24px)',
      display: 'flex',
      flexDirection: 'column',
      gap: 20
    }
  }, entry.gMood && /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement(Eyebrow, {
    kanji: "気"
  }, "How it felt"), /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: FB,
      fontSize: 15,
      color: v('fg')
    }
  }, entry.gMood)), discs.length > 0 && /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement(Eyebrow, {
    kanji: "型"
  }, "Worked on"), /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: FB,
      fontSize: 15,
      color: v('fg')
    }
  }, discs.join(' · '))), katas.length > 0 && /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement(Eyebrow, {
    kanji: "型"
  }, "Kata"), /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: FB,
      fontSize: 15,
      color: v('fg')
    }
  }, katas.join(' · '))), sections.map((s, i) => /*#__PURE__*/React.createElement("div", {
    key: i
  }, /*#__PURE__*/React.createElement(Eyebrow, {
    kanji: s.kanji
  }, s.q), /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: FB,
      fontSize: 15.5,
      lineHeight: 1.6,
      color: v('fg'),
      whiteSpace: 'pre-wrap'
    }
  }, s.a)))));
}

// ════════════════════════════════════════════════════════════════
// SAVED CONFIRMATION
// ════════════════════════════════════════════════════════════════
function Saved({
  stats,
  onDone,
  onHistory
}) {
  return /*#__PURE__*/React.createElement("div", {
    style: {
      height: '100%',
      background: v('bg-inverse'),
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '0 34px',
      textAlign: 'center'
    }
  }, /*#__PURE__*/React.createElement("img", {
    src: asset('crestSilver', 'assets/crest-black-silver.png'),
    alt: "",
    style: {
      width: 88,
      height: 88,
      objectFit: 'contain',
      marginBottom: 26
    }
  }), /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: FJ,
      fontWeight: 700,
      fontSize: 30,
      color: v('silver-300'),
      marginBottom: 6
    }
  }, "礼"), /*#__PURE__*/React.createElement("h2", {
    style: {
      fontFamily: FD,
      fontWeight: 600,
      fontSize: 30,
      lineHeight: 1.15,
      color: v('paper'),
      margin: '0 0 14px',
      whiteSpace: 'nowrap'
    }
  }, "Entry saved"), /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: FD,
      fontStyle: 'italic',
      fontSize: 16,
      lineHeight: 1.6,
      color: v('silver-300'),
      margin: '0 0 26px',
      maxWidth: 280
    }
  }, "Tonight's training is recorded. The practice speaks for itself."), /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: FM,
      fontSize: 12,
      letterSpacing: '0.08em',
      color: v('silver-500'),
      textTransform: 'uppercase',
      marginBottom: 30
    }
  }, stats.count, " ", stats.count === 1 ? 'night' : 'nights', " logged", stats.streak > 1 ? ` · ${stats.streak}-night streak` : ''), /*#__PURE__*/React.createElement(Primary, {
    onClick: onDone,
    style: {
      width: 200
    }
  }, "Done"), stats.count > 0 && /*#__PURE__*/React.createElement("button", {
    onClick: onHistory,
    style: {
      marginTop: 16,
      background: 'none',
      border: 'none',
      cursor: 'pointer',
      fontFamily: FB,
      fontSize: 13.5,
      fontWeight: 500,
      color: v('silver-300'),
      textDecoration: 'underline',
      textUnderlineOffset: 3
    }
  }, "View all entries"));
}

// ════════════════════════════════════════════════════════════════
// REVIEW · KATA LIBRARY · RANK  (the "remember + practice" half)
// ════════════════════════════════════════════════════════════════

// Back-arrow header + title used by the new screens (mirrors History's header).
function ScreenHeader({
  kanji,
  eyebrow,
  title,
  onBack,
  meta
}) {
  return /*#__PURE__*/React.createElement("div", {
    style: {
      padding: 'calc(env(safe-area-inset-top) + 14px) 22px 0'
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between'
    }
  }, /*#__PURE__*/React.createElement("button", {
    onClick: onBack,
    style: {
      background: 'none',
      border: 'none',
      cursor: 'pointer',
      fontFamily: FB,
      fontSize: 22,
      color: v('fg-muted'),
      padding: 4,
      lineHeight: 1
    }
  }, "←"), meta && /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: FM,
      fontSize: 11.5,
      fontWeight: 500,
      letterSpacing: '0.08em',
      color: v('fg-subtle'),
      textTransform: 'uppercase'
    }
  }, meta)), eyebrow && /*#__PURE__*/React.createElement("div", {
    style: {
      marginTop: 14
    }
  }, /*#__PURE__*/React.createElement(Eyebrow, {
    kanji: kanji
  }, eyebrow)), /*#__PURE__*/React.createElement("h2", {
    style: {
      fontFamily: FD,
      fontWeight: 600,
      fontSize: 30,
      lineHeight: 1.1,
      letterSpacing: '-0.02em',
      color: v('fg'),
      margin: eyebrow ? 0 : '14px 0 0'
    }
  }, title), /*#__PURE__*/React.createElement("hr", {
    style: {
      border: 0,
      borderTop: `2px solid ${v('crest-red')}`,
      width: 44,
      margin: '14px 0 12px'
    }
  }));
}

// Bordered navigation row (same shape as the chooser's "Past entries" button).
function RowLink({
  kanji,
  title,
  sub,
  onClick,
  right
}) {
  return /*#__PURE__*/React.createElement("button", {
    onClick: onClick,
    style: {
      width: '100%',
      cursor: 'pointer',
      display: 'flex',
      alignItems: 'center',
      gap: 12,
      background: 'transparent',
      border: `1px solid ${v('border')}`,
      borderRadius: 6,
      padding: '14px 16px',
      fontFamily: FB,
      textAlign: 'left'
    }
  }, kanji && /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: FJ,
      fontWeight: 700,
      fontSize: 18,
      color: v('crest-red'),
      flexShrink: 0,
      width: 22,
      textAlign: 'center'
    }
  }, kanji), /*#__PURE__*/React.createElement("span", {
    style: {
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'flex-start',
      gap: 2,
      minWidth: 0,
      flex: 1
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      fontSize: 14,
      fontWeight: 600,
      color: v('fg')
    }
  }, title), sub && /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: FM,
      fontSize: 11,
      color: v('fg-subtle'),
      letterSpacing: '0.03em',
      whiteSpace: 'nowrap',
      overflow: 'hidden',
      textOverflow: 'ellipsis',
      maxWidth: '100%'
    }
  }, sub)), /*#__PURE__*/React.createElement("span", {
    style: {
      fontSize: 18,
      color: v('fg-subtle'),
      flexShrink: 0
    }
  }, right || '→'));
}

// Read-only note card (recent refine notes, resurfaced entries, latest kata note).
function NoteCard({
  label,
  text,
  meta,
  onClick,
  clamp = 3
}) {
  const inner = /*#__PURE__*/React.createElement(React.Fragment, null, label && /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: FM,
      fontSize: 10,
      fontWeight: 500,
      letterSpacing: '0.08em',
      textTransform: 'uppercase',
      color: v('crest-red'),
      marginBottom: 5
    }
  }, label), /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: FB,
      fontSize: 14,
      lineHeight: 1.5,
      color: v('fg'),
      overflow: 'hidden',
      textOverflow: 'ellipsis',
      display: '-webkit-box',
      WebkitLineClamp: clamp,
      WebkitBoxOrient: 'vertical'
    }
  }, text), meta && /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: FM,
      fontSize: 10.5,
      color: v('fg-subtle'),
      marginTop: 6,
      letterSpacing: '0.03em'
    }
  }, meta));
  const style = {
    textAlign: 'left',
    width: '100%',
    display: 'block',
    background: v('bg-elevated'),
    border: `1px solid ${v('border')}`,
    borderRadius: 6,
    padding: '12px 15px',
    boxShadow: v('shadow-1')
  };
  return onClick ? /*#__PURE__*/React.createElement("button", {
    onClick: onClick,
    style: {
      ...style,
      cursor: 'pointer'
    }
  }, inner) : /*#__PURE__*/React.createElement("div", {
    style: style
  }, inner);
}
const KATA_STATUS = [{
  id: 'learning',
  label: 'Learning'
}, {
  id: 'polishing',
  label: 'Polishing'
}, {
  id: 'solid',
  label: 'Solid'
}];
function StatusPill({
  status
}) {
  const meta = KATA_STATUS.find(s => s.id === status);
  const solid = status === 'solid';
  return /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: FM,
      fontSize: 10,
      fontWeight: 600,
      letterSpacing: '0.06em',
      textTransform: 'uppercase',
      padding: '3px 8px',
      borderRadius: 9999,
      whiteSpace: 'nowrap',
      color: meta ? solid ? v('paper') : v('crest-red') : v('fg-subtle'),
      background: solid ? v('crest-red') : 'transparent',
      border: `1px solid ${meta ? v('crest-red') : v('border-strong')}`
    }
  }, meta ? meta.label : 'Untracked');
}

// ── Review: pull material back out before practice ──────────────
function Review({
  entries,
  rank,
  kataStatus,
  grading,
  onBack,
  onOpenKata,
  onOpenEntry
}) {
  const next = nextBelt(rank);
  const sheet = gradingFor(next);
  const focus = sheet ? sheet.req.filter(r => grading[reqId(sheet.to, r)] !== 'ready') : [];
  const inProgress = KATA_LIBRARY.filter(k => {
    const st = (kataStatus[k.name] || {}).status;
    return st === 'learning' || st === 'polishing';
  });
  const refine = lastRefineNotes(entries, 3);
  const resurfaced = resurfacedEntry(entries);
  const nothing = !focus.length && !inProgress.length && !refine.length && !resurfaced;
  const daysAgo = ms => Math.max(1, Math.round((Date.now() - ms) / DAY));
  const kataNote = name => notesForKata(entries, name)[0];
  const groupGap = {
    display: 'flex',
    flexDirection: 'column',
    gap: 10
  };
  return /*#__PURE__*/React.createElement("div", {
    style: {
      height: '100%',
      background: v('bg'),
      display: 'flex',
      flexDirection: 'column'
    }
  }, /*#__PURE__*/React.createElement(ScreenHeader, {
    kanji: "稽古",
    eyebrow: "Before practice",
    title: "Warm up your mind",
    onBack: onBack
  }), /*#__PURE__*/React.createElement("div", {
    style: {
      flex: 1,
      overflow: 'auto',
      padding: '2px 22px calc(env(safe-area-inset-bottom) + 24px)',
      display: 'flex',
      flexDirection: 'column',
      gap: 24
    }
  }, /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: FD,
      fontStyle: 'italic',
      fontSize: 16,
      lineHeight: 1.55,
      color: v('fg-muted'),
      margin: '0 0 2px'
    }
  }, "A few things worth carrying onto the mat tonight."), nothing && /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: FB,
      fontSize: 14,
      lineHeight: 1.6,
      color: v('fg-subtle')
    }
  }, "Once you've logged a few sessions, marked some katas in progress, or set the belt you're testing toward, this screen gathers them here to review before class."), focus.length > 0 && /*#__PURE__*/React.createElement("div", {
    style: groupGap
  }, /*#__PURE__*/React.createElement(Eyebrow, {
    kanji: "道"
  }, "Toward ", next), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      flexWrap: 'wrap',
      gap: 8
    }
  }, focus.slice(0, 8).map(r => /*#__PURE__*/React.createElement("span", {
    key: reqId(sheet.to, r),
    style: {
      fontFamily: FB,
      fontSize: 13,
      color: v('fg'),
      background: v('bg-elevated'),
      border: `1px solid ${v('border')}`,
      borderRadius: 9999,
      padding: '7px 13px'
    }
  }, reqName(r))))), inProgress.length > 0 && /*#__PURE__*/React.createElement("div", {
    style: groupGap
  }, /*#__PURE__*/React.createElement(Eyebrow, {
    kanji: "型"
  }, "Katas in progress"), inProgress.map(k => {
    const note = kataNote(k.name);
    return /*#__PURE__*/React.createElement("button", {
      key: k.name,
      onClick: () => onOpenKata(k.name),
      style: {
        textAlign: 'left',
        width: '100%',
        cursor: 'pointer',
        background: v('bg-elevated'),
        border: `1px solid ${v('border')}`,
        borderRadius: 6,
        padding: '12px 15px',
        boxShadow: v('shadow-1')
      }
    }, /*#__PURE__*/React.createElement("div", {
      style: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
        marginBottom: note ? 6 : 0
      }
    }, /*#__PURE__*/React.createElement("span", {
      style: {
        fontFamily: FB,
        fontSize: 14.5,
        fontWeight: 600,
        color: v('fg')
      }
    }, k.name), /*#__PURE__*/React.createElement(StatusPill, {
      status: (kataStatus[k.name] || {}).status
    })), note && /*#__PURE__*/React.createElement("div", {
      style: {
        fontFamily: FB,
        fontSize: 13,
        lineHeight: 1.5,
        color: v('fg-muted'),
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        display: '-webkit-box',
        WebkitLineClamp: 2,
        WebkitBoxOrient: 'vertical'
      }
    }, entryPreview(note)));
  })), refine.length > 0 && /*#__PURE__*/React.createElement("div", {
    style: groupGap
  }, /*#__PURE__*/React.createElement(Eyebrow, {
    kanji: "改"
  }, "To refine"), refine.map(r => /*#__PURE__*/React.createElement(NoteCard, {
    key: r.id,
    text: r.text,
    meta: `${fmtShort(r.savedAt)} · ${daysAgo(r.savedAt)} days ago`,
    onClick: () => onOpenEntry(r.id)
  }))), resurfaced && /*#__PURE__*/React.createElement("div", {
    style: groupGap
  }, /*#__PURE__*/React.createElement(Eyebrow, {
    kanji: "心"
  }, "From the archive"), /*#__PURE__*/React.createElement(NoteCard, {
    label: `${daysAgo(resurfaced.savedAt)} days ago you noted`,
    text: entryPreview(resurfaced),
    meta: fmtShort(resurfaced.savedAt),
    onClick: () => onOpenEntry(resurfaced.id)
  }))));
}

// ── Kata library: every form, grouped by the belt that introduces it ──
function KataLibrary({
  entries,
  kataStatus,
  onBack,
  onOpen
}) {
  const groups = RANKS.map(belt => ({
    belt,
    items: KATA_LIBRARY.filter(k => k.belt === belt)
  })).filter(g => g.items.length);
  const tracked = KATA_LIBRARY.filter(k => (kataStatus[k.name] || {}).status).length;
  return /*#__PURE__*/React.createElement("div", {
    style: {
      height: '100%',
      background: v('bg'),
      display: 'flex',
      flexDirection: 'column'
    }
  }, /*#__PURE__*/React.createElement(ScreenHeader, {
    kanji: "型",
    eyebrow: "Your forms",
    title: "Kata library",
    onBack: onBack,
    meta: `${tracked} of ${KATA_LIBRARY.length} tracked`
  }), /*#__PURE__*/React.createElement("div", {
    style: {
      flex: 1,
      overflow: 'auto',
      padding: '2px 22px calc(env(safe-area-inset-bottom) + 24px)',
      display: 'flex',
      flexDirection: 'column',
      gap: 14
    }
  }, groups.map(g => /*#__PURE__*/React.createElement("div", {
    key: g.belt,
    style: {
      display: 'flex',
      flexDirection: 'column',
      gap: 9
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: FM,
      fontSize: 10.5,
      fontWeight: 500,
      letterSpacing: '0.12em',
      textTransform: 'uppercase',
      color: v('fg-subtle'),
      margin: '6px 0 0'
    }
  }, g.belt), g.items.map(k => {
    const n = notesForKata(entries, k.name).length;
    return /*#__PURE__*/React.createElement("button", {
      key: k.name,
      onClick: () => onOpen(k.name),
      style: {
        cursor: 'pointer',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
        textAlign: 'left',
        background: v('bg-elevated'),
        border: `1px solid ${v('border')}`,
        borderRadius: 6,
        padding: '13px 16px',
        boxShadow: v('shadow-1')
      }
    }, /*#__PURE__*/React.createElement("span", {
      style: {
        display: 'flex',
        flexDirection: 'column',
        gap: 3,
        minWidth: 0
      }
    }, /*#__PURE__*/React.createElement("span", {
      style: {
        fontFamily: FB,
        fontSize: 15,
        fontWeight: 600,
        color: v('fg')
      }
    }, k.name), k.gloss && /*#__PURE__*/React.createElement("span", {
      style: {
        fontFamily: FB,
        fontSize: 12,
        color: v('fg-subtle')
      }
    }, k.gloss), /*#__PURE__*/React.createElement("span", {
      style: {
        fontFamily: FM,
        fontSize: 11,
        color: v('fg-subtle'),
        letterSpacing: '0.03em'
      }
    }, n, " ", n === 1 ? 'note' : 'notes')), /*#__PURE__*/React.createElement(StatusPill, {
      status: (kataStatus[k.name] || {}).status
    }));
  })))));
}

// ── Kata detail: status + every note ever tagged with this form ──
function KataView({
  name,
  entries,
  kataStatus,
  onBack,
  onSetStatus,
  onOpenEntry
}) {
  const status = (kataStatus[name] || {}).status;
  const notes = notesForKata(entries, name);
  const belt = kataBelt(name);
  const gloss = (KATA_LIBRARY.find(k => k.name === name) || {}).gloss;
  const gradedAt = SYLLABUS.filter(s => s.req.some(r => reqName(r) === name)).map(s => s.to);
  return /*#__PURE__*/React.createElement("div", {
    style: {
      height: '100%',
      background: v('bg'),
      display: 'flex',
      flexDirection: 'column'
    }
  }, /*#__PURE__*/React.createElement(ScreenHeader, {
    kanji: "型",
    eyebrow: belt ? `Introduced at ${belt}` : 'Kata',
    title: name,
    onBack: onBack
  }), /*#__PURE__*/React.createElement("div", {
    style: {
      flex: 1,
      overflow: 'auto',
      padding: '2px 22px calc(env(safe-area-inset-bottom) + 24px)',
      display: 'flex',
      flexDirection: 'column',
      gap: 20
    }
  }, gloss && /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: FD,
      fontStyle: 'italic',
      fontSize: 16,
      lineHeight: 1.5,
      color: v('fg-muted'),
      marginTop: -4
    }
  }, gloss), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      flexDirection: 'column',
      gap: 10
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: FB,
      fontSize: 10.5,
      fontWeight: 600,
      letterSpacing: '0.12em',
      textTransform: 'uppercase',
      color: v('fg-subtle')
    }
  }, "Where you're at"), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      flexWrap: 'wrap',
      gap: 8
    }
  }, KATA_STATUS.map(s => /*#__PURE__*/React.createElement(Chip, {
    key: s.id,
    active: status === s.id,
    onClick: () => onSetStatus(name, status === s.id ? null : s.id)
  }, s.label))), gradedAt.length > 0 && /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: FB,
      fontSize: 12.5,
      color: v('fg-subtle')
    }
  }, "Graded at: ", gradedAt.join(' · '))), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      flexDirection: 'column',
      gap: 10
    }
  }, /*#__PURE__*/React.createElement(Eyebrow, {
    kanji: "心"
  }, "Your notes"), notes.length === 0 ? /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: FB,
      fontSize: 13.5,
      lineHeight: 1.6,
      color: v('fg-subtle')
    }
  }, "No entries tagged with ", name, " yet. Tag a session with this kata and your notes will gather here over time.") : notes.map(e => /*#__PURE__*/React.createElement(NoteCard, {
    key: e.id,
    label: fmtShort(e.savedAt),
    text: entryPreview(e),
    onClick: () => onOpenEntry(e.id)
  })))));
}

// ── Rank: current belt, the grading checklist, promotion log ──
function GradingItem({
  item,
  state,
  onCycle,
  onOpenKata
}) {
  const name = reqName(item),
    gloss = reqGloss(item),
    kata = KATA_NAMES.includes(name);
  const label = state === 'ready' ? 'Ready ✓' : state === 'working' ? 'Working' : 'To do';
  const filled = state === 'ready';
  return /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      alignItems: 'center',
      gap: 10,
      padding: '11px 14px',
      background: v('bg-elevated'),
      border: `1px solid ${v('border')}`,
      borderRadius: 6,
      boxShadow: v('shadow-1')
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      flex: 1,
      minWidth: 0
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: FB,
      fontSize: 14,
      fontWeight: 500,
      color: v('fg')
    }
  }, name), gloss && /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: FB,
      fontSize: 12,
      color: v('fg-subtle'),
      marginTop: 1
    }
  }, gloss), kata && /*#__PURE__*/React.createElement("button", {
    onClick: () => onOpenKata(name),
    style: {
      background: 'none',
      border: 'none',
      cursor: 'pointer',
      padding: '2px 0 0',
      fontFamily: FM,
      fontSize: 10.5,
      fontWeight: 500,
      letterSpacing: '0.04em',
      color: v('crest-red')
    }
  }, "View notes →")), /*#__PURE__*/React.createElement("button", {
    onClick: onCycle,
    style: {
      cursor: 'pointer',
      flexShrink: 0,
      whiteSpace: 'nowrap',
      fontFamily: FM,
      fontSize: 10.5,
      fontWeight: 600,
      letterSpacing: '0.06em',
      textTransform: 'uppercase',
      padding: '6px 12px',
      borderRadius: 9999,
      color: filled ? v('paper') : state === 'working' ? v('crest-red') : v('fg-subtle'),
      background: filled ? v('crest-red') : 'transparent',
      border: `1px solid ${state ? v('crest-red') : v('border-strong')}`
    }
  }, label));
}
function RankView({
  rank,
  grading,
  onBack,
  onPromote,
  onSetGrading,
  onOpenKata
}) {
  const [picking, setPicking] = useState(false);
  const [pending, setPending] = useState(null);
  const current = rank.current || null;
  const next = nextBelt(rank);
  const sheet = gradingFor(next);
  const prog = gradingProgress(grading, sheet);
  const log = [...(rank.log || [])].sort((a, b) => b.date - a.date);
  const normal = sheet ? sheet.req.filter(r => !isReview(r)) : [];
  const review = sheet ? sheet.req.filter(r => isReview(r)) : [];
  const cycle = r => {
    const id = reqId(sheet.to, r),
      cur = grading[id];
    onSetGrading(id, cur === 'working' ? 'ready' : cur === 'ready' ? null : 'working');
  };
  const label = {
    fontFamily: FB,
    fontSize: 10.5,
    fontWeight: 600,
    letterSpacing: '0.12em',
    textTransform: 'uppercase',
    color: v('fg-subtle')
  };
  return /*#__PURE__*/React.createElement("div", {
    style: {
      height: '100%',
      background: v('bg'),
      display: 'flex',
      flexDirection: 'column'
    }
  }, /*#__PURE__*/React.createElement(ScreenHeader, {
    kanji: "道",
    eyebrow: "Your rank",
    title: current || 'Set your belt',
    onBack: onBack,
    meta: next ? `Testing toward ${next}` : 'Top rank'
  }), /*#__PURE__*/React.createElement("div", {
    style: {
      flex: 1,
      overflow: 'auto',
      padding: '2px 22px calc(env(safe-area-inset-bottom) + 24px)',
      display: 'flex',
      flexDirection: 'column',
      gap: 22
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      flexDirection: 'column',
      gap: 10
    }
  }, !picking && !pending && /*#__PURE__*/React.createElement("button", {
    onClick: () => setPicking(true),
    style: {
      alignSelf: 'flex-start',
      background: 'none',
      border: 'none',
      cursor: 'pointer',
      fontFamily: FB,
      fontSize: 13,
      fontWeight: 600,
      color: v('crest-red'),
      padding: 0,
      textDecoration: 'underline',
      textUnderlineOffset: 3
    }
  }, current ? 'Change belt / log a promotion' : 'Set your current belt'), picking && !pending && /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      flexDirection: 'column',
      gap: 10
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: label
  }, "Which belt do you hold now?"), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      gap: 7,
      flexWrap: 'wrap'
    }
  }, RANKS.map(b => /*#__PURE__*/React.createElement(Chip, {
    key: b,
    active: b === current,
    onClick: () => {
      setPending(b);
      setPicking(false);
    }
  }, b)))), pending && /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      flexDirection: 'column',
      gap: 10,
      background: v('bg-elevated'),
      border: `1px solid ${v('border')}`,
      borderRadius: 6,
      padding: '14px 15px',
      boxShadow: v('shadow-1')
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: FB,
      fontSize: 14,
      color: v('fg')
    }
  }, "Record ", /*#__PURE__*/React.createElement("strong", null, pending), " as your belt (as of today)?"), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      gap: 14,
      alignItems: 'center'
    }
  }, /*#__PURE__*/React.createElement(Primary, {
    style: {
      padding: '10px 18px'
    },
    onClick: () => {
      onPromote(pending);
      setPending(null);
    }
  }, "Confirm"), /*#__PURE__*/React.createElement("button", {
    onClick: () => setPending(null),
    style: {
      background: 'none',
      border: 'none',
      cursor: 'pointer',
      fontFamily: FB,
      fontSize: 13.5,
      fontWeight: 500,
      color: v('fg-subtle')
    }
  }, "Cancel")))), sheet ? /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      flexDirection: 'column',
      gap: 12
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      alignItems: 'baseline',
      justifyContent: 'space-between',
      gap: 10
    }
  }, /*#__PURE__*/React.createElement(Eyebrow, {
    kanji: "道"
  }, "Grading for ", next), /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: FM,
      fontSize: 11,
      fontWeight: 500,
      color: v('fg-subtle')
    }
  }, prog.ready, " of ", prog.total, " ready")), /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      flexDirection: 'column',
      gap: 9
    }
  }, normal.map(r => /*#__PURE__*/React.createElement(GradingItem, {
    key: reqId(sheet.to, r),
    item: r,
    state: grading[reqId(sheet.to, r)],
    onCycle: () => cycle(r),
    onOpenKata: onOpenKata
  }))), review.length > 0 && /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      flexDirection: 'column',
      gap: 9
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      ...label,
      marginTop: 4
    }
  }, "Review · carried forward"), review.map(r => /*#__PURE__*/React.createElement(GradingItem, {
    key: reqId(sheet.to, r),
    item: r,
    state: grading[reqId(sheet.to, r)],
    onCycle: () => cycle(r),
    onOpenKata: onOpenKata
  })))) : /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: FB,
      fontSize: 14,
      lineHeight: 1.6,
      color: v('fg-muted')
    }
  }, current === 'Black' ? 'You’ve reached the top rank — the practice continues.' : 'Set your current belt above to see the requirements for your next grading.'), log.length > 0 && /*#__PURE__*/React.createElement("div", {
    style: {
      display: 'flex',
      flexDirection: 'column',
      gap: 10
    }
  }, /*#__PURE__*/React.createElement(Eyebrow, {
    kanji: "礼"
  }, "Belt history"), log.map((l, i) => /*#__PURE__*/React.createElement("div", {
    key: i,
    style: {
      display: 'flex',
      alignItems: 'baseline',
      justifyContent: 'space-between',
      gap: 10,
      padding: '10px 14px',
      background: v('bg-elevated'),
      border: `1px solid ${v('border')}`,
      borderRadius: 6
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: FB,
      fontSize: 14,
      fontWeight: 600,
      color: v('fg')
    }
  }, l.rank), /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: FM,
      fontSize: 11,
      color: v('fg-subtle')
    }
  }, fmtShort(l.date)))))));
}

// ════════════════════════════════════════════════════════════════
// ROOT
// ════════════════════════════════════════════════════════════════
function Root() {
  const [store, setStore] = useState(loadState); // { entries, draft, rank, kataStatus, grading }
  const [view, setView] = useState('choose'); // choose | entry | saved | history | view | review | katas | kata | rank
  const [viewingId, setViewingId] = useState(null);
  const [viewingKata, setViewingKata] = useState(null);
  const [entryReturn, setEntryReturn] = useState('history'); // where the entry view's back arrow returns
  const [kataReturn, setKataReturn] = useState('katas'); // where the kata detail's back arrow returns
  const [, force] = useState(0);
  useEffect(() => {
    // Cormorant can mis-measure at first paint; re-render once webfonts settle.
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => force(n => n + 1));
    // Ask the browser not to evict this origin's storage — the journal lives in localStorage.
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(STORE, JSON.stringify(store));
    } catch (e) {}
  }, [store]);
  const data = store.draft;
  const stats = computeStats(store.entries);
  const set = patch => setStore(s => ({
    ...s,
    draft: {
      ...s.draft,
      ...patch
    }
  }));
  const startEntry = mode => {
    setStore(s => ({
      ...s,
      draft: {
        ...s.draft,
        mode,
        startedAt: s.draft.startedAt || Date.now()
      }
    }));
    setView('entry');
  };
  const saveEntry = () => {
    if (!draftHasContent(store.draft)) return; // never save a fully-empty entry
    setStore(s => {
      const d = s.draft;
      // Re-saving an edited entry keeps its identity and savedAt (chronology, streaks).
      if (d.editingId && s.entries.some(e => e.id === d.editingId)) {
        const entries = s.entries.map(e => e.id === d.editingId ? {
          ...e,
          mode: d.mode,
          gAnswers: d.gAnswers,
          gMood: d.gMood,
          gDiscs: d.gDiscs,
          cAns: d.cAns,
          katas: d.katas,
          editedAt: Date.now()
        } : e);
        return {
          ...s,
          entries,
          draft: emptyDraft()
        };
      }
      const entry = {
        id: (d.startedAt || Date.now()) + '-' + Math.random().toString(36).slice(2, 7),
        savedAt: Date.now(),
        mode: d.mode,
        gAnswers: d.gAnswers,
        gMood: d.gMood,
        gDiscs: d.gDiscs,
        cAns: d.cAns,
        katas: d.katas
      };
      return {
        ...s,
        entries: [...s.entries, entry],
        draft: emptyDraft()
      };
    });
    setView('saved');
  };
  const deleteEntry = id => {
    setStore(s => ({
      ...s,
      entries: s.entries.filter(e => e.id !== id)
    }));
    setView(entryReturn);
  };

  // Open an entry / kata detail, remembering which screen to return to.
  const openEntry = (id, from) => {
    setViewingId(id);
    setEntryReturn(from);
    setView('view');
  };
  const openKata = (name, from) => {
    setViewingKata(name);
    setKataReturn(from);
    setView('kata');
  };

  // Rank / kata-status / grading mutations (all migration-safe patches on the store).
  const setKataStatus = (name, status) => setStore(s => {
    const ks = {
      ...s.kataStatus
    };
    if (!status) delete ks[name];else ks[name] = {
      status,
      updatedAt: Date.now()
    };
    return {
      ...s,
      kataStatus: ks
    };
  });
  const setGrading = (id, val) => setStore(s => {
    const g = {
      ...s.grading
    };
    if (!val) delete g[id];else g[id] = val;
    return {
      ...s,
      grading: g
    };
  });
  const promote = belt => setStore(s => ({
    ...s,
    rank: {
      current: belt,
      since: Date.now(),
      log: [...(s.rank && s.rank.log || []), {
        rank: belt,
        date: Date.now()
      }]
    }
  }));

  // Load a saved entry back into the draft for editing (replaces any current draft).
  const editEntry = entry => {
    setStore(s => ({
      ...s,
      draft: {
        mode: entry.mode || 'guided',
        gStep: 0,
        gAnswers: {
          ...(entry.gAnswers || {})
        },
        gMood: entry.gMood || '',
        gDiscs: {
          ...(entry.gDiscs || {})
        },
        cAns: {
          ...(entry.cAns || {})
        },
        katas: {
          ...(entry.katas || {})
        },
        startedAt: entry.savedAt,
        editingId: entry.id
      }
    }));
    setView('entry');
  };
  const importText = text => {
    const r = parseImport(text, store);
    setStore(s => ({
      ...s,
      ...r.patch
    }));
    return r;
  };

  // JSON export is the real (re-importable) backup, so it clears the reminder;
  // the markdown export doesn't count.
  const exportBackup = () => {
    exportJson(store);
    setStore(s => ({
      ...s,
      lastBackupAt: Date.now()
    }));
  };
  const snoozeBackup = () => setStore(s => ({
    ...s,
    backupSnoozedAt: Date.now()
  }));
  let screen;
  if (view === 'choose') {
    screen = /*#__PURE__*/React.createElement(Chooser, {
      onPick: startEntry,
      onHistory: () => setView('history'),
      stats: stats,
      refine: lastRefineNote(store.entries),
      rank: store.rank,
      onReview: () => setView('review'),
      onKatas: () => setView('katas'),
      onRank: () => setView('rank'),
      backup: backupDue(store),
      onBackup: exportBackup,
      onSnoozeBackup: snoozeBackup
    });
  } else if (view === 'saved') {
    screen = /*#__PURE__*/React.createElement(Saved, {
      stats: stats,
      onDone: () => setView('choose'),
      onHistory: () => setView('history')
    });
  } else if (view === 'history') {
    screen = /*#__PURE__*/React.createElement(History, {
      entries: store.entries,
      stats: stats,
      onBack: () => setView('choose'),
      onOpen: id => openEntry(id, 'history'),
      onImportText: importText,
      onExportJson: exportBackup
    });
  } else if (view === 'review') {
    screen = /*#__PURE__*/React.createElement(Review, {
      entries: store.entries,
      rank: store.rank,
      kataStatus: store.kataStatus,
      grading: store.grading,
      onBack: () => setView('choose'),
      onOpenKata: name => openKata(name, 'review'),
      onOpenEntry: id => openEntry(id, 'review')
    });
  } else if (view === 'katas') {
    screen = /*#__PURE__*/React.createElement(KataLibrary, {
      entries: store.entries,
      kataStatus: store.kataStatus,
      onBack: () => setView('choose'),
      onOpen: name => openKata(name, 'katas')
    });
  } else if (view === 'kata') {
    screen = /*#__PURE__*/React.createElement(KataView, {
      name: viewingKata,
      entries: store.entries,
      kataStatus: store.kataStatus,
      onBack: () => setView(kataReturn),
      onSetStatus: setKataStatus,
      onOpenEntry: id => openEntry(id, 'kata')
    });
  } else if (view === 'rank') {
    screen = /*#__PURE__*/React.createElement(RankView, {
      rank: store.rank,
      grading: store.grading,
      onBack: () => setView('choose'),
      onPromote: promote,
      onSetGrading: setGrading,
      onOpenKata: name => openKata(name, 'rank')
    });
  } else if (view === 'view') {
    const entry = store.entries.find(e => e.id === viewingId);
    screen = entry ? /*#__PURE__*/React.createElement(EntryView, {
      entry: entry,
      onBack: () => setView(entryReturn),
      onDelete: () => deleteEntry(entry.id),
      onEdit: () => editEntry(entry),
      editNeedsConfirm: draftHasContent(data) && data.editingId !== entry.id
    }) : /*#__PURE__*/React.createElement(History, {
      entries: store.entries,
      stats: stats,
      onBack: () => setView('choose'),
      onOpen: id => openEntry(id, 'history'),
      onImportText: importText,
      onExportJson: exportBackup
    });
  } else {
    const common = {
      data,
      set,
      mode: data.mode,
      setMode: m => set({
        mode: m
      }),
      onBack: () => setView('choose'),
      onSave: saveEntry
    };
    screen = data.mode === 'guided' ? /*#__PURE__*/React.createElement(GuidedFlow, common) : /*#__PURE__*/React.createElement(CardsFlow, common);
  }
  return /*#__PURE__*/React.createElement(Shell, null, screen);
}
ReactDOM.createRoot(document.getElementById('root')).render(/*#__PURE__*/React.createElement(Root, null));
