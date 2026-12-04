# Project memory

## Product intent & audience

- App built with Vite + React, backed by Supabase (client + Edge Functions).
- Uses a Supabase Edge Function `reset-user-password` for password reset; protected by session verification (no client-side account checks).

## Brand personality & voice

- Not yet inferred.

## Visual design & UX direction

- Not yet inferred.

## Decisions, constraints & rationale

- Source files are flat in `src` (no real `lib/`, `components/`, `screens/` subfolders). Imports use alias subpaths (`@/lib/...`, `@/components/...`, `@/screens/...`); resolved by adding alias mappings in config (vite + tsconfig) rather than rewriting imports. Keep these aliases working when adding files.
- `@` alias points to `src`.
- `src/index.ts` was a misplaced Deno Edge Function; moved to `supabase/functions/reset-user-password/` so TypeScript doesn't compile it. Function config file also relocated from `src` (old name `admin-reset-password`) to the standard location. Don't place Deno/Edge files under `src`.

## Open questions & assumptions

- Assumption: the flat `src` layout is intentional; alias-based imports are the convention going forward.
- Unknown: product domain, audience, and design system — no visual/brand context yet.