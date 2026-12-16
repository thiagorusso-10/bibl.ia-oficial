import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

// Fallback URL prevents build-time crash when DATABASE_URL is not set yet
const connectionString =
    process.env.DATABASE_URL || "postgresql://dummy:dummy@localhost:5432/dummy";

const sql = neon(connectionString);

export const db = drizzle(sql, { schema });
