import { execFileSync } from "node:child_process";
import { rmSync } from "node:fs";

/** Fresh migrated SQLite file for the integration tests. */
export default function setup() {
  const env = { ...process.env, DATABASE_URL: "file:./prisma/test.db" };
  for (const f of ["prisma/test.db", "prisma/test.db-journal", "prisma/test.db-wal", "prisma/test.db-shm"]) {
    rmSync(f, { force: true });
  }
  execFileSync("npx", ["prisma", "migrate", "deploy"], { env, stdio: "pipe" });
}
