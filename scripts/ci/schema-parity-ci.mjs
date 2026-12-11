// ---------------------------------------------------------------------------
// The CI form of test:schema-parity (11 Dec 2026): after migrations are applied to PRODUCTION, TEST and PRODUCTION
// must hold the identical set of applied migration versions. scripts/test-schema-parity.mjs does the same on a laptop
// by linking each project in turn; in CI each project has a different database password, so this reads the list
// through Supabase's Management API instead, with the access token alone. A SELECT, nothing else.
//
//   node scripts/ci/schema-parity-ci.mjs
// ---------------------------------------------------------------------------

import { PROD_REF, TEST_REF } from '../db-target.mjs'

const token = process.env.SUPABASE_ACCESS_TOKEN
if (!token) {
  console.error('SUPABASE_ACCESS_TOKEN is not set. Parity NOT checked: this run proves nothing.')
  process.exit(1)
}

const SQL = 'select version from supabase_migrations.schema_migrations order by version'

async function applied(ref) {
  const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: SQL }),
  })
  if (!res.ok) throw new Error(`${ref}: HTTP ${res.status} ${(await res.text()).slice(0, 300)}`)
  const rows = await res.json()
  if (!Array.isArray(rows)) throw new Error(`${ref}: unexpected answer ${JSON.stringify(rows).slice(0, 300)}`)
  return rows.map((r) => String(r.version))
}

let test, prod
try {
  test = await applied(TEST_REF)
  prod = await applied(PROD_REF)
} catch (e) {
  console.error(`Could not read the applied migrations: ${e.message}. Parity NOT checked: this run proves nothing.`)
  process.exit(1)
}

const onlyTest = test.filter((v) => !prod.includes(v))
const onlyProd = prod.filter((v) => !test.includes(v))
if (onlyTest.length === 0 && onlyProd.length === 0) {
  console.log(`PASS: TEST (${TEST_REF}) and PRODUCTION (${PROD_REF}) have applied the identical migration set (${test.length}).`)
  process.exit(0)
}
console.log('FAIL: TEST and PRODUCTION have diverged.')
for (const v of onlyTest) console.log(`  + ${v}  (on TEST only)`)
for (const v of onlyProd) console.log(`  - ${v}  (on PRODUCTION only)`)
process.exit(1)
