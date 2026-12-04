/*
# Protection des colonnes PIN de profiles

1. Problème corrigé
- `profiles` était lisible en entier par les comptes connectés (GRANT SELECT
  général d'une migration précédente). Les nouvelles colonnes pin_hash /
  pin_salt seraient donc téléchargeables par l'application, ce qui permettrait
  de tester les 10 000 combinaisons hors ligne.
2. Changements
- Retrait du SELECT général sur `profiles` pour `authenticated`.
- SELECT limité aux colonnes utiles à l'application :
  id, phone, subscription_status, trial_ends_at, subscription_ends_at,
  is_admin, passe_temps, created_at.
- pin_hash et pin_salt ne sont JAMAIS exposés : la vérification passe
  uniquement par les fonctions verify_owner_pin / set_owner_pin.
3. Notes
- Aucune donnée modifiée ; migration ré-exécutable.
*/

REVOKE SELECT ON profiles FROM authenticated;

GRANT SELECT (
  id, phone, subscription_status, trial_ends_at, subscription_ends_at,
  is_admin, passe_temps, created_at
) ON profiles TO authenticated;
