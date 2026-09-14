import { resolve } from "node:path";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { client, db } from "./index.js";

await migrate(db, { migrationsFolder: resolve(process.cwd(), "drizzle") });
await client.end();
