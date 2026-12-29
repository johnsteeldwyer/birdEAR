// The rules of the quiz. Nothing in here touches the page.

export const ROUND = 10;
export const LEVELS = ["easy", "medium", "hard"];
export const REGIONS = ["Nevada", "Hawaii", "Florida", "Georgia"];

/** Whether a bird is found in a region. "all" fits every bird. */
export const isIn = (region) => (b) => region === "all" || region in b.regions;

const shuffle = (list) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

const pickWeighted = (list, weight) => {
  let target = Math.random() * list.reduce((sum, x) => sum + weight(x), 0);
  return list.find((x) => (target -= weight(x)) < 0) ?? list.at(-1);
};

/**
 * birds and groups come from birds.json. Pass only birds that have a recording.
 * Only birds in the region are asked. Wrong choices come from there too, and from
 * elsewhere only when the region has too few that fit.
 */
export function makeQuiz(birds, groups, region = "all") {
  const near = isIn(region);
  const nearFirst = (list) => [...list.filter(near), ...list.filter((b) => !near(b))];
  const texture = Object.fromEntries(groups.map((g) => [g.id, g.texture]));
  const kind = (b) => texture[b.group];
  const alike = (b) => birds.filter((x) => x.group === b.group && x.id !== b.id);

  // Birds that make a different kind of sound, in one list per kind.
  const contrasting = (b, familiarOnly) => {
    const lists = {};
    for (const x of birds) {
      if (kind(x) !== kind(b) && (!familiarOnly || x.isFamiliar)) (lists[kind(x)] ??= []).push(x);
    }
    return Object.values(lists);
  };
  const onePerKind = (lists, n) =>
    nearFirst(shuffle(lists).map((list) => nearFirst(shuffle(list))[0])).slice(0, n);

  const wrongChoices = {
    easy: (b) => onePerKind(contrasting(b, true), 3),
    medium: (b) => [...nearFirst(shuffle(alike(b))).slice(0, 1), ...onePerKind(contrasting(b, false), 2)],
    hard: (b) => nearFirst(shuffle(alike(b))).slice(0, 3),
  };

  // The birds that can be the answer. "only" is a list of bird ids, or null for every bird.
  const pool = (level, written, only = null) => (written ? local : withChoices(level))
    .filter((b) => !only || only.includes(b.id));

  // Birds with enough wrong choices. This never changes, so it is worked out once per level.
  const local = birds.filter(near), ready = {};
  const withChoices = (level) => ready[level] ??= local.filter((b) => wrongChoices[level](b).length === 3);

  return {
    pool,
    /**
     * Returns { answer, choices } as bird ids, or null when there are too few birds.
     * Every bird is asked once before any repeats, and never twice in a row if there is another.
     */
    ask(level, written, asked = [], weight = () => 1, only = null) {
      const all = pool(level, written, only);
      if (!all.length) return null;
      const fresh = all.filter((b) => !asked.includes(b.id));
      const notLast = all.filter((b) => b.id !== asked.at(-1));
      const answer = pickWeighted([fresh, notLast, all].find((list) => list.length), weight);
      const choices = written ? [] : shuffle([answer, ...wrongChoices[level](answer)]);
      return { answer: answer.id, choices: choices.map((b) => b.id) };
    },
  };
}

export const normalize = (text) => text
  .normalize("NFD").replace(/[\u0300-\u036f'\u2018\u2019\u02bb]/g, "").toLowerCase()
  .replace(/[^a-z]+/g, " ").trim()
  .replace(/^the /, "").replace(/\bgrey\b/g, "gray");

/** Letters added, dropped or changed. Two neighbors swapped count as one slip. */
export function editDistance(a, b) {
  let before = [], row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1), row[j] + 1, next[j - 1] + 1);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) next[j] = Math.min(next[j], before[j - 2] + 1);
    }
    before = row;
    row = next;
  }
  return row[b.length];
}

// Short words allow one slip, so that "willow" is not read as "yellow".
const slipsPerWordOk = (typed, name) => {
  const a = typed.split(" "), b = name.split(" ");
  return a.length !== b.length || a.every((w, i) => editDistance(w, b[i]) <= (w.length < 8 ? 1 : 2));
};

/**
 * Marks a typed name as "right", "wrong" or "vague" (it fits several birds, like "owl",
 * or leaves out the kind of bird, like "blue").
 * Pass every bird, including any without recordings, so that shared names are noticed.
 * Short names only have to be clear within the region: "jay" is enough where Blue Jay is the only one.
 */
export function makeChecker(birds, region = "all") {
  const entries = birds.map((b) => ({
    id: b.id,
    near: isIn(region)(b),
    names: [b.name, b.scientificName, ...b.aliases].map(normalize),
    words: normalize(b.name).split(" "),
  }));
  const local = entries.filter((e) => e.near);
  return (text, answerId) => {
    const typed = normalize(text);
    if (!typed) return "wrong";
    const mark = (hits) => hits.length > 1 ? "vague" : hits[0].id === answerId ? "right" : "wrong";

    const exact = entries.filter((e) => e.names.includes(typed));
    if (exact.length) return mark(exact);

    const joined = typed.replaceAll(" ", ""); // "mocking bird" fits "mockingbird"
    const words = local.some((e) => e.words.includes(joined)) ? [joined] : typed.split(" ");
    const partial = local.filter((e) => words.every((w) => e.words.includes(w)));
    if (partial.length) return partial.some((e) => words.includes(e.words.at(-1))) ? mark(partial) : "vague";

    // A typo counts only when no other bird is as close.
    const allowed = typed.length < 5 ? 0 : typed.length < 9 ? 1 : 2;
    const scored = local.map((e) => ({
      id: e.id,
      d: Math.min(...(typed.includes(" ") ? e.names : [...e.names, e.words.at(-1)])
        .map((n) => slipsPerWordOk(typed, n) ? editDistance(typed, n) : Infinity)),
    }));
    const best = Math.min(...scored.map((s) => s.d));
    if (best <= allowed) return mark(scored.filter((s) => s.d === best));
    const nearlyPartial = !typed.includes(" ") && local.some((e) => e.words.some((w) => editDistance(typed, w) <= allowed));
    return nearlyPartial ? "vague" : "wrong";
  };
}

/** Adds one answer to a bird's record. "recent" holds the last five, oldest first. */
export const addAnswer = (record, right) => ({
  asked: (record?.asked ?? 0) + 1,
  right: (record?.right ?? 0) + (right ? 1 : 0),
  recent: [...(record?.recent ?? []), right].slice(-5),
});

/**
 * Sorts a bird into a pile, like flash cards:
 * new (never asked), known (last three right), tricky (two or more of the last five missed), or learning.
 */
export function pile(record) {
  if (!record?.asked) return "new";
  const { asked, right, recent = [] } = record, missed = asked - right;
  // Records from before "recent" was kept only have totals to go on.
  if (recent.length < Math.min(asked, 3)) {
    return asked >= 3 && !missed ? "known" : missed >= 2 && right / asked <= 0.6 ? "tricky" : "learning";
  }
  if (recent.length >= 3 && recent.slice(-3).every(Boolean)) return "known";
  return recent.filter((r) => !r).length >= 2 ? "tricky" : "learning";
}

/** Tricky birds come up about four times as often as known ones. */
export const studyWeight = (record) => ({ tricky: 4, learning: 2, new: 2, known: 1 })[pile(record)];

/** For sorting by most missed. The +2 keeps a single unlucky miss from topping the list. */
export const missRate = (record) => record ? (record.asked - record.right) / (record.asked + 2) : 0;
