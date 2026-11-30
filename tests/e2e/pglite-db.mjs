import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import * as schema from '../../src/lib/server/db/schema/index.ts';
import { semearDesenvolvimento } from '../../src/lib/server/bootstrap/semente-dev.ts';

const WORKSPACE = process.cwd();
const pg = new PGlite();
await pg.waitReady;

const migDir = path.join(WORKSPACE, 'src/lib/server/db/migrations');
const files = fs
	.readdirSync(migDir)
	.filter((f) => f.endsWith('.sql'))
	.sort();

for (const file of files) {
	const sqlText = fs.readFileSync(path.join(migDir, file), 'utf8');
	for (const stmt of sqlText.split('--> statement-breakpoint')) {
		if (stmt.trim()) await pg.exec(stmt);
	}
}

const database = drizzle(pg, { schema });
await semearDesenvolvimento(database);

// Pessoa menor (17 anos) determinística para testar fluxos LGPD na UI.
const { rows: teams } = await pg.query(`SELECT id FROM team LIMIT 1`);
const teamId = teams[0].id;
const { rows: roles } = await pg.query(
	`SELECT id FROM role WHERE team_id = $1 AND key = 'visitante' LIMIT 1`,
	[teamId]
);
const roleVisitanteId = roles[0].id;
const minorId = '018f0000-0000-7000-8000-000000000999';
const hoje = new Date();
const nascMenor = `${hoje.getFullYear() - 17}-03-15`;

await pg.query(
	`INSERT INTO person (id, team_id, full_name, birth_date) VALUES ($1, $2, 'Lucas Andrade (17a)', $3)`,
	[minorId, teamId, nascMenor]
);
await pg.query(
	`INSERT INTO person_profile (id, person_id, status, birth_date) VALUES ($1, $2, 'visitante', $3)`,
	[crypto.randomUUID(), minorId, nascMenor]
);
await pg.query(
	`INSERT INTO person_role (id, person_id, role_id, scope_type) VALUES ($1, $2, $3, 'self')`,
	[crypto.randomUUID(), minorId, roleVisitanteId]
);

export function db() {
	return database;
}
export async function closeDb() {}
export function setTestDatabase() {}
export { schema };
