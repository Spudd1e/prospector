// Fills a running dev server with demo data through the public API.
// Usage: bun run dev (one terminal), then bun run seed (another).
// Override the target with BASE_URL, e.g. BASE_URL=http://localhost:4000 bun run seed.
const base = Bun.env.BASE_URL ?? "http://localhost:3000";

async function send<T>(method: "POST" | "PATCH", path: string, data: object): Promise<T> {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${await res.text()}`);
  return (await res.json()) as T;
}

const post = <T>(path: string, data: object) => send<T>("POST", path, data);

const demo = [
  {
    shaft: "Research",
    veins: [
      {
        vein: "Reading notes",
        nuggets: [
          {
            title: "Atomic notes",
            content:
              "# Atomic notes\n\nOne idea per note, so each can be **linked** and reused on its own.\n\n- Keep it short\n- Give it a clear title",
            tags: ["pkm"],
          },
          {
            title: "Spaced repetition",
            content: "## Spaced repetition\n\nReview at growing intervals: a day, a week, a month.",
            tags: ["learning", "pkm"],
          },
        ],
      },
      {
        vein: "Papers",
        nuggets: [{ title: "Attention is all you need", content: "Transformers.", tags: ["ml"] }],
      },
    ],
  },
  {
    shaft: "Projects",
    veins: [
      {
        vein: "Prospector",
        nuggets: [
          {
            title: "Smelting idea",
            content: "## Smelting\n\nCombine nuggets into an ingot without copying them.",
            tags: ["design"],
          },
          {
            title: "MVP checklist",
            content: "## MVP checklist\n\n- [x] editor\n- [ ] search\n- [ ] ingots",
            tags: ["planning"],
          },
        ],
      },
    ],
  },
];

// Links between Nuggets, added once every Nugget has an address: each is a paragraph appended to a
// Nugget, where `{{Title}}` becomes a Markdown link to that Nugget's page.
const links = {
  "Atomic notes": "Revisit them with {{Spaced repetition}}.",
  "Spaced repetition": "Works best on {{Atomic notes}}.",
  "Smelting idea": "Builds on {{Atomic notes}}.",
  "MVP checklist": "Still to design: {{Smelting idea}}.",
};

// Ingots in the Vault, smelted from the Nuggets above (by title).
const ingots = [
  {
    title: "How I take notes",
    description: "The note-taking ideas in one place.",
    nuggets: ["Atomic notes", "Spaced repetition"],
  },
  {
    title: "Prospector overview",
    description: "Where the project is heading.",
    nuggets: ["MVP checklist", "Smelting idea", "Atomic notes"],
  },
];

try {
  const nuggetIds = new Map<string, string>();
  const nuggetUrls = new Map<string, string>();
  for (const s of demo) {
    const shaft = await post<{ id: string }>("/api/shafts", { title: s.shaft });
    for (const v of s.veins) {
      const vein = await post<{ id: string }>("/api/veins", { title: v.vein, shaftId: shaft.id });
      for (const n of v.nuggets) {
        const nugget = await post<{ id: string }>("/api/nuggets", { ...n, veinId: vein.id });
        nuggetIds.set(n.title, nugget.id);
        nuggetUrls.set(n.title, `${base}/shafts/${shaft.id}/veins/${vein.id}/nuggets/${nugget.id}`);
      }
    }
  }
  const contents = new Map(
    demo.flatMap((s) => s.veins.flatMap((v) => v.nuggets.map((n) => [n.title, n.content]))),
  );
  for (const [source, text] of Object.entries(links)) {
    const linked = text.replace(
      /\{\{(.+?)\}\}/g,
      (_, title) => `[${title}](${nuggetUrls.get(title)})`,
    );
    await send("PATCH", `/api/nuggets/${nuggetIds.get(source)}`, {
      content: `${contents.get(source)}\n\n${linked}`,
    });
  }
  for (const i of ingots) {
    await post("/api/ingots", {
      title: i.title,
      description: i.description,
      nuggetIds: i.nuggets.map((title) => nuggetIds.get(title)!),
    });
  }
  console.log(`Seeded demo data into ${base}`);
} catch (err) {
  console.error(`Seeding failed. Is the dev server running at ${base}?\n`, err);
  process.exit(1);
}
