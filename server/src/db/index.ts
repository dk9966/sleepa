import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { env } from "../env.js";
import * as schema from "./schema.js";

const local = /localhost|127\.0\.0\.1/.test(env.DATABASE_URL);
const client = postgres(env.DATABASE_URL, local ? {} : { ssl: "prefer" });
export const db = drizzle(client, { schema });
export { client };
