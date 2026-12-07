import pg from "pg"
import { drizzle } from "drizzle-orm/node-postgres"
import * as schema from "./schema"
import { env } from "../config/env";

const pool = new pg.Pool({ connectionString: env.AI_DATABASE_URL })

export const db = drizzle({ client: pool, schema });