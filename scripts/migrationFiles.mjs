import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

const DIRS = ["better-auth_migrations", "db"];
const dated = (f) => /^\d{4}-\d{2}-\d{2}/.test(f);

/**
 * The .sql files in the order they have to run: sign-in's own, then the files in db/ without a date, then the dated ones,
 * oldest first. A dated file may change a table that an undated one makes, so on a new database it has to come later.
 */
export function migrationFiles(root) {
  return DIRS.flatMap((d) => {
    const dir = join(root, d);
    return existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".sql")).sort((a, b) => Number(dated(a)) - Number(dated(b)) || (a < b ? -1 : 1)).map((f) => ({ name: `${d}/${f}`, path: join(dir, f) })) : [];
  });
}
