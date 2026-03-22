import postgres from "postgres";

if (!process.env.CHORDS_DATABASE_URL) {
	console.error(
		"CHORDS_DATABASE_URL is not set. Set this environment variable to a PostgreSQL connection string, e.g.:\n" +
		"  export CHORDS_DATABASE_URL=postgres://user:pass@localhost:5432/chords",
	);
	process.exit(1);
}

const sql = postgres(process.env.CHORDS_DATABASE_URL);

export async function checkConnection() {
	try {
		await sql`SELECT 1`;
	} catch (err) {
		const msg = err instanceof Error ? err.message : String(err);
		console.error(
			`Failed to connect to the database.\n` +
			`  CHORDS_DATABASE_URL: ${process.env.CHORDS_DATABASE_URL!.replace(/:([^/@]+)@/, ":***@")}\n` +
			`  Error: ${msg}\n\n` +
			`Check that PostgreSQL is running and the connection string is correct.`,
		);
		process.exit(1);
	}
}

export default sql;
