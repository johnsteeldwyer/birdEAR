// The rules of the quiz. Nothing in here touches the page.

export const ROUND = 10;
export const LEVELS = ["easy", "medium", "hard"];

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

/** birds and groups come from birds.json. Pass only birds that have a recording. */
export function makeQuiz(birds, groups) {
  const texture = Object.fromEntries(groups.map((g) => [g.id, g.texture]));
  const kind = (b) => texture[b.group];
  const alike = (b) => birds.filter((x) => x.group === b.group && x.id !== b.id);

  // Birds that make a different kind of sound, in one list per kind.
  const contrasting = (b, familiarOnly) =>
    Object.values(Object.groupBy(
      birds.filter((x) => kind(x) !== kind(b) && (!familiarOnly || x.isFamiliar)), kind));
  const onePerKind = (lists, n) =>
    shuffle(lists).slice(0, n).map((list) => shuffle(list)[0]);

  const wrongChoices = {
    easy: (b) => onePerKind(contrasting(b, true), 3),
    medium: (b) => [...shuffle(alike(b)).slice(0, 1), ...onePerKind(contrasting(b, false), 2)],
    hard: (b) => shuffle(alike(b)).slice(0, 3),
  };

  const pool = (level, written) => birds
    .filter((b) => level !== "easy" || b.isFamiliar)
    .filter((b) => written || wrongChoices[level](b).length === 3);

  return {
    pool,
    /** Returns { answer, choices } as bird ids, or null when there are too few birds. */
    ask(level, written, asked = [], weight = () => 1) {
      const all = pool(level, written);
      if (!all.length) return null;
      const fresh = all.filter((b) => !asked.includes(b.id));
      const answer = pickWeighted(fresh.length ? fresh : all, weight);
      const choices = written ? [] : shuffle([answer, ...wrongChoices[level](answer)]);
      return { answer: answer.id, choices: choices.map((b) => b.id) };
    },
  };
}

export const normalize = (text) => text
  .normalize("NFD").replace(/[\u0300-\u036f'\u2019]/g, "").toLowerCase()
  .replace(/[^a-z]+/g, " ").trim()
  .replace(/^the /, "").replace(/\bgrey\b/g, "gray");

export function editDistance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1), row[j] + 1, next[j - 1] + 1);
    }
    row = next;
  }
  return row[b.length];
}

/**
 * Marks a typed name as "right", "wrong" or "vague" (it fits several birds, like "owl").
 * Pass every bird, including any without recordings, so that shared names are noticed.
 */
export function makeChecker(birds) {
  const entries = birds.map((b) => ({
    id: b.id,
    names: [b.name, b.scientificName, ...b.aliases].map(normalize),
    words: normalize(b.name).split(" "),
  }));
  return (text, answerId) => {
    const typed = normalize(text);
    if (!typed) return "wrong";
    const mark = (hits) => hits.length > 1 ? "vague" : hits[0].id === answerId ? "right" : "wrong";

    const exact = entries.filter((e) => e.names.includes(typed));
    if (exact.length) return mark(exact);

    const joined = typed.replaceAll(" ", ""); // "mocking bird" fits "mockingbird"
    const words = entries.some((e) => e.words.includes(joined)) ? [joined] : typed.split(" ");
    const partial = entries.filter((e) => words.every((w) => e.words.includes(w)));
    if (partial.length) return mark(partial);

    // A typo counts only when no other bird is as close.
    const allowed = typed.length < 5 ? 0 : typed.length < 9 ? 1 : 2;
    const scored = entries.map((e) => ({
      id: e.id,
      d: Math.min(...(typed.includes(" ") ? e.names : [...e.names, ...e.words]).map((n) => editDistance(typed, n))),
    }));
    const best = Math.min(...scored.map((s) => s.d));
    return best <= allowed ? mark(scored.filter((s) => s.d === best)) : "wrong";
  };
}

/** Birds you tend to miss come up as much as three times as often. */
export const missWeight = (record) =>
  record?.asked ? 1 + 2 * (1 - record.right / record.asked) : 1.5;
