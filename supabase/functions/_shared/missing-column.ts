// ===========================================================================
// GENERATED FILE — DO NOT EDIT.
//
// This is src/lib/missing-column.ts, copied here by scripts/sync-shared-code.mjs so the edge
// functions (Deno, which cannot import from src/) run the SAME code the app
// does. Change the source, then run:
//
//     npm run sync:shared
//
// A hand edit here is overwritten by the next sync, and test:food-db-parity
// fails for as long as this file differs from what the script would write.
// ===========================================================================

// ---------------------------------------------------------------------------
// A DATABASE THAT HAS NOT RUN THE MIGRATION YET
// ---------------------------------------------------------------------------
// Migrations here are applied by hand, on another machine, at a time the
// deployed client cannot know (CLAUDE.md: db:push-both needs a typed phrase
// and a terminal). So there is no deploy order that guarantees the column a
// payload names already exists, and a client that assumes it does is one
// unapplied migration away from a dead feature.
//
// PostgREST resolves column names against its schema cache at PARSE time, so
// naming an unknown column is rejected whichever operator follows it — in a
// select, in an insert, in a filter. That is why reads here use `select('*')`
// and map fields in JS rather than naming the new column: `*` needs no column
// to exist, and `row.newCol ?? fallback` reads correctly on both sides of the
// migration. Writes cannot do that (a payload key IS the column name), so
// they retry once without the key.
//
// The shape of the error, which is the whole reason this file exists rather
// than the check being inlined twice: PostgREST reports a missing column as
// PGRST204 with the column named in the message, but older/other paths report
// it as a plain message mentioning the column and the schema cache. Matching
// only the code misses half of them.
// ---------------------------------------------------------------------------

/** True when `error` is the database saying it has never heard of `column`. */
export function isMissingColumnError(error: { code?: string; message?: string } | null | undefined, column: string): boolean {
  if (!error) return false
  const msg = String(error.message ?? '')
  return error.code === 'PGRST204' || (msg.includes(column) && /column|schema cache/i.test(msg))
}

type WriteError = { code?: string; message?: string }

/**
 * A WRITE CARRYING A COLUMN THE DATABASE MAY NOT HAVE YET: with it first, and
 * once more without it only when the answer is that the column is unknown.
 * `value` undefined writes the row as it stands.
 */
export async function writeWithOptionalColumn<T extends object, E extends WriteError>(
  write: (row: T) => PromiseLike<{ error: E | null }>,
  row: T,
  column: string,
  value: unknown,
): Promise<{ error: E | null }> {
  if (value === undefined) return await write(row)
  const first = await write({ ...row, [column]: value })
  return isMissingColumnError(first.error, column) ? await write(row) : first
}
