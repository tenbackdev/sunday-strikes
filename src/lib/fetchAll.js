import { supabase } from './supabase'

// Helpers for queries whose result size grows with the user's history.
// Both return { data, error } like a Supabase query, but data is null on any
// failure so callers never render a partial result as if it were complete.

// PostgREST puts .in() values in the URL; ~620 UUIDs is enough to get a 400.
const ID_BATCH_SIZE = 100

// Must not exceed the project's max_rows (1000 by default), or a capped page
// looks like the last page and the loop stops early.
const PAGE_SIZE = 1000

// Runs `table.select(columns).in(column, ids)` in parallel batches.
export async function fetchByIds(table, columns, ids, column = 'id') {
  const uniqueIds = [...new Set(ids)]
  const chunks = []
  for (let i = 0; i < uniqueIds.length; i += ID_BATCH_SIZE) chunks.push(uniqueIds.slice(i, i + ID_BATCH_SIZE))
  const results = await Promise.all(chunks.map(chunk =>
    supabase.from(table).select(columns).in(column, chunk)
  ))
  const failed = results.find(r => r.error)
  if (failed) {
    console.error(`Failed to load ${table} by id:`, failed.error)
    return { data: null, error: failed.error }
  }
  return { data: results.flatMap(r => r.data ?? []), error: null }
}

// Pages through every row of a query. `buildQuery` must return a fresh query
// builder each call. `id` is appended as a tiebreaker so rows sharing an
// order value can't be skipped or repeated across page boundaries.
export async function fetchAllRows(buildQuery) {
  const rows = []
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await buildQuery().order('id').range(from, from + PAGE_SIZE - 1)
    if (error) {
      console.error('Failed to load rows:', error)
      return { data: null, error }
    }
    rows.push(...data)
    if (data.length < PAGE_SIZE) return { data: rows, error: null }
  }
}
