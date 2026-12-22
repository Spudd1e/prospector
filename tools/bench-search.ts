// Search benchmark on a throwaway database. Not in CI: timings flake.
// Usage: bun run bench:search [--nuggets=10000] [--clients=10] [--seconds=5]
// Exits 1 if single-query p95 latency or the index size is over budget.
import { Database } from "bun:sqlite";
import { mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { migrateDatabase } from "../src/server/db/drivers/sqlite/migrate";

const P95_BUDGET_MS = 100;
const SHAFTS = 50;
const VEINS_PER_SHAFT = 10;
const INGOTS = 500;
const QUERIES = 200;
const WRITES = 500;

const { values } = parseArgs({
  options: {
    nuggets: { type: "string", default: "10000" },
    clients: { type: "string", default: "10" },
    seconds: { type: "string", default: "5" },
  },
});
const NUGGETS = Number(values.nuggets);
const CLIENTS = Number(values.clients);
const SECONDS = Number(values.seconds);
if (![NUGGETS, CLIENTS, SECONDS].every((n) => Number.isInteger(n) && n > 0)) {
  throw new Error("--nuggets, --clients and --seconds must be positive whole numbers");
}

// Seeded, so every run measures the same data and queries.
let state = 1;
const random = () => {
  state = (state * 48271) % 2147483647;
  return state / 2147483647;
};
const letters = "abcdefghijklmnopqrstuvwxyz";
const vocabulary = Array.from({ length: 5000 }, () =>
  Array.from({ length: 3 + Math.floor(random() * 7) }, () => letters[Math.floor(random() * 26)]).join(""),
);
// Skewed like real text: a few words are in nearly every Nugget, most are rare.
const word = () => vocabulary[Math.floor(vocabulary.length ** random()) - 1]!;
const text = (count: number) => Array.from({ length: count }, word).join(" ");
const body = () => `# ${text(3)}\n\n${text(70)}\n\n- ${text(70)}`;
const tagPool = Array.from({ length: 100 }, (_, i) => vocabulary[i * 37]!);
const tags = () =>
  JSON.stringify([...new Set(Array.from({ length: Math.floor(random() * 4) }, () => tagPool[Math.floor(random() * 100)]))]);

const dir = mkdtempSync(join(tmpdir(), "prospector-bench-"));
const path = join(dir, "bench.sqlite");
const now = new Date().toISOString();
const insertNugget = (sqlite: Database) => {
  const insert = sqlite.query(
    "INSERT INTO nuggets (id, title, content, veinId, tags, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?)",
  );
  return (i: number) =>
    insert.run(`n${i}`, text(4), body(), `v${i % (SHAFTS * VEINS_PER_SHAFT)}`, tags(), now, now);
};

function seed(): string[] {
  const sqlite = new Database(path, { create: true });
  migrateDatabase(sqlite);
  const samples: string[] = [];
  sqlite.transaction(() => {
    for (let s = 0; s < SHAFTS; s++) {
      sqlite.run("INSERT INTO shafts (id, title, createdAt, updatedAt) VALUES (?, ?, ?, ?)", [`s${s}`, text(2), now, now]);
      for (let v = 0; v < VEINS_PER_SHAFT; v++) {
        const id = s * VEINS_PER_SHAFT + v;
        sqlite.run("INSERT INTO veins (id, title, shaftId, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?)", [`v${id}`, text(2), `s${s}`, now, now]);
      }
    }
    const add = insertNugget(sqlite);
    for (let i = 0; i < NUGGETS; i++) add(i);
    for (let i = 0; i < INGOTS; i++) {
      sqlite.run("INSERT INTO ingots (id, title, description, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?)", [`i${i}`, text(4), text(30), now, now]);
    }
  })();
  const sample = sqlite.query<{ content: string }, [string]>("SELECT content FROM nuggets WHERE id = ?");
  for (let i = 0; i < QUERIES; i++) {
    samples.push(sample.get(`n${Math.floor(random() * NUGGETS)}`)!.content);
  }
  sqlite.close();
  return samples;
}

// Words taken from one Nugget, so each query has at least one match.
// `prefix` cuts the last word to that many letters.
function queries(samples: string[], words: number, prefix?: number): string[] {
  return samples.map((content) => {
    const from = content.split(/\W+/).filter(Boolean);
    const picked = Array.from({ length: words }, () => from[Math.floor(random() * from.length)]!);
    if (prefix) picked.push(picked.pop()!.slice(0, prefix));
    return picked.join(" ");
  });
}

const failures: string[] = [];
const percentile = (sorted: number[], p: number) =>
  sorted[Math.min(Math.ceil((p / 100) * sorted.length), sorted.length) - 1]!;

// `budgeted` is off under load: clients that never pause queue behind each other, so that is only reported.
function report(label: string, times: number[], { extra = "", budgeted = true } = {}) {
  const sorted = [...times].sort((a, b) => a - b);
  const [p50, p95, p99] = [50, 95, 99].map((p) => percentile(sorted, p)) as [number, number, number];
  console.log(`  ${label.padEnd(26)} p50 ${p50.toFixed(1).padStart(6)}  p95 ${p95.toFixed(1).padStart(6)}  p99 ${p99.toFixed(1).padStart(6)} ms${extra}`);
  if (budgeted && p95 >= P95_BUDGET_MS) failures.push(`${label}: p95 ${p95.toFixed(1)} ms`);
}

async function time(run: () => unknown): Promise<number> {
  const started = performance.now();
  await run();
  return performance.now() - started;
}

async function benchQueries(samples: string[]) {
  // Imported here: the driver opens DB_PATH as soon as it loads.
  Bun.env.DB_PATH = path;
  const { db } = await import("../src/server/db/drivers");
  const { apiRoutes } = await import("../src/server/routes");
  const server = apiRoutes.listen(0);
  const get = async (q: string) => {
    const res = await fetch(`http://localhost:${server.server!.port}/api/search?q=${encodeURIComponent(q)}`);
    if (!res.ok) throw new Error(`GET /api/search -> ${res.status}`);
    await res.json();
  };

  const sets = [1, 2, 3].flatMap((words) =>
    [undefined, 2].map((prefix) => ({
      label: `${words} word${words > 1 ? "s" : ""}${prefix ? ", prefix" : ""}`,
      list: queries(samples, words, prefix),
    })),
  );
  // The first keystroke of a type-ahead matches nearly everything.
  sets.push({ label: "1 letter", list: queries(samples, 1, 1) });
  for (const [name, run] of [
    ["repository", (q: string) => db.search.search(q, { limit: 20 })],
    ["HTTP", get],
  ] as const) {
    console.log(`\nLatency, ${name} (${QUERIES} queries each)`);
    for (const { label, list } of sets) {
      const times = [];
      for (const q of list) times.push(await time(() => run(q)));
      report(label, times);
    }
  }

  console.log(`\nLoad, ${CLIENTS} concurrent HTTP clients for ${SECONDS}s (mixed queries)`);
  const mixed = sets.flatMap((s) => s.list);
  const times: number[] = [];
  const end = performance.now() + SECONDS * 1000;
  const elapsed = await time(() =>
    Promise.all(
      Array.from({ length: CLIENTS }, async () => {
        while (performance.now() < end) {
          const q = mixed[Math.floor(random() * mixed.length)]!;
          times.push(await time(() => get(q)));
        }
      }),
    ),
  );
  report("under load", times, {
    extra: `  ${Math.round(times.length / (elapsed / 1000))} queries/s`,
    budgeted: false,
  });
  await server.stop();
}

/** A compacted copy of the seeded database. */
function copy(name: string): Database {
  const target = join(dir, name);
  const source = new Database(path);
  source.run("VACUUM INTO ?", [target]);
  source.close();
  return new Database(target);
}

function dropIndex(sqlite: Database) {
  for (const table of ["shafts", "veins", "nuggets", "ingots"]) {
    for (const event of ["insert", "update", "delete"]) sqlite.run(`DROP TRIGGER ${table}_search_${event}`);
    sqlite.run(`DROP TABLE ${table}_fts`);
  }
  sqlite.run("DROP TABLE search_rows");
  sqlite.run("VACUUM");
}

async function benchWrites(label: string, sqlite: Database) {
  const add = insertNugget(sqlite);
  const update = sqlite.query("UPDATE nuggets SET title = ?, content = ?, updatedAt = ? WHERE id = ?");
  const inserts = await time(() => {
    for (let i = 0; i < WRITES; i++) add(NUGGETS + i);
  });
  const updates = await time(() => {
    for (let i = 0; i < WRITES; i++) update.run(text(4), body(), now, `n${i}`);
  });
  console.log(`  ${label.padEnd(26)} insert ${(inserts / WRITES).toFixed(3)} ms  update ${(updates / WRITES).toFixed(3)} ms`);
}

async function benchStorage() {
  const indexed = copy("indexed.sqlite");
  const plain = copy("plain.sqlite");
  const withIndex = statSync(indexed.filename).size;
  dropIndex(plain);
  const without = statSync(plain.filename).size;
  const mb = (bytes: number) => `${(bytes / 1e6).toFixed(1)} MB`;
  console.log(`\nSize: ${mb(without)} without the index, ${mb(withIndex)} with it (+${mb(withIndex - without)})`);
  if (withIndex - without > without) {
    failures.push(`size: the index takes ${mb(withIndex - without)}, more than the ${mb(without)} base database`);
  }

  console.log(`\nWrite cost (${WRITES} single-statement commits each)`);
  await benchWrites("without triggers", plain);

  await benchWrites("with triggers", indexed);
  for (const sqlite of [indexed, plain]) sqlite.close();
}

try {
  console.log(`Seeding ${NUGGETS} Nuggets in ${SHAFTS} Shafts x ${VEINS_PER_SHAFT} Veins, and ${INGOTS} Ingots…`);
  const samples = seed();
  await benchStorage();
  await benchQueries(samples);
} finally {
  rmSync(dir, { recursive: true, force: true });
}

if (failures.length) {
  console.error(`\nOVER BUDGET\n  ${failures.join("\n  ")}`);
  process.exit(1);
}
console.log(`\nWithin budget: single-query p95 under ${P95_BUDGET_MS} ms, index no larger than the base database.`);
process.exit(0);
