/** Turns planner rows into search hits. Pure, so the shaping can be tested; the route does the querying. */
export type SearchHit = { group: string; title: string; hint: string | null; href: string };

type Row = Record<string, unknown>;
const s = (v: unknown) => (typeof v === "string" ? v : "");

export function plannerHits(rows: {
  goals: Row[];
  steps: Row[];
  tasks: Row[];
  journal: Row[];
  jars: Row[];
  library: Row[];
  chores: Row[];
}): SearchHit[] {
  const goalTitle = new Map(rows.goals.map((g) => [s(g.id), s(g.title)]));
  return [
    ...rows.goals.map((g) => ({ group: "Goals", title: s(g.title), hint: g.status === "done" ? "done" : g.scope === "household" ? "shared" : null, href: `/plan/${s(g.id)}` })),
    ...rows.steps.map((m) => ({ group: "Goal steps", title: s(m.title), hint: goalTitle.get(s(m.goal_id)) ?? null, href: `/plan/${s(m.goal_id)}` })),
    ...rows.tasks.map((t) => ({ group: "Tasks", title: s(t.title), hint: t.planned_date ? `planned ${s(t.planned_date)}` : t.due_date ? `due ${s(t.due_date)}` : null, href: "/plan/tasks" })),
    // A journal hit shows only the date, never a snippet: it is private writing.
    ...rows.journal.map((j) => ({ group: "Journal", title: new Date(`${s(j.entry_date)}T12:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }), hint: null, href: `/journal?date=${s(j.entry_date)}` })),
    ...rows.jars.map((j) => ({ group: "Jars", title: `${s(j.emoji) ? `${s(j.emoji)} ` : ""}${s(j.name)}`, hint: j.scope === "household" ? "shared" : null, href: `/jars/${s(j.id)}` })),
    ...rows.library.map((l) => ({ group: "Library", title: s(l.title), hint: [s(l.author), l.status === "reading" ? "reading" : l.status === "done" ? "finished" : "to read"].filter(Boolean).join(" · "), href: "/library" })),
    ...rows.chores.map((c) => ({ group: "Chores", title: `${s(c.emoji) ? `${s(c.emoji)} ` : ""}${s(c.name)}`, hint: null, href: "/chores" })),
  ];
}
