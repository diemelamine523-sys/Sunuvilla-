# Project memory

## Product intent & audience

- Application de gestion de locations/propriétés (Vite + React, backend Supabase : tables + Edge Functions).
- Domaines de données : logements, réservations, électricité, ménage, profils utilisateurs, abonnements.
- Espace administrateur réservé à un numéro patron spécifique (764066240) ; les autres comptes sont en période d'essai gratuit de 14 jours.
- UI en français.

## Brand personality & voice

- Not yet inferred.

## Visual design & UX direction

- Écrans d'attente : afficher un état d'erreur explicite avec actions (« Réessayer », « Se déconnecter ») plutôt qu'un spinner infini — pattern à conserver pour les chargements bloquants.

## Decisions, constraints & rationale

- Source files flat in `src` (no real `lib/`, `components/`, `screens/` subfolders). Imports use alias subpaths (`@/lib/...`, `@/components/...`, `@/screens/...`); resolved via alias mappings in vite + tsconfig config. Keep these aliases working when adding files; `@` points to `src`.
- Don't place Deno/Edge Function files under `src` — they live in `supabase/functions/` (e.g. `reset-user-password`, ex-`admin-reset-password`), protected by session verification.
- Mot de passe : réinitialisation via Edge Function Supabase, sans vérification de compte côté client.
- Les migrations Supabase (11 scripts) sont dans le projet mais n'avaient jamais été appliquées ; elles l'ont été manuellement dans l'ordre. À l'avenir, vérifier si de nouvelles migrations doivent être rejouées sur la base.
- Le flux post-connexion dépend de l'existence d'une ligne `profiles` pour l'utilisateur ; une lecture échouée ou vide doit lever une erreur visible, jamais boucler sur le spinner.

## Open questions & assumptions

- Assumption : le layout plat de `src` avec alias `@` est la convention à maintenir.
- Inconnu : identité de marque, design system, préférences visuelles — aucun contexte visuel pour l'instant.
- À confirmer : gestion de fin d'essai de 14 jours et facturation des abonnements.