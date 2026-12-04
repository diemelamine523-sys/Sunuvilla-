/*
# Accès à son propre profil : lecture des colonnes sûres + création automatique

1. Problème corrigé
- L'application ne parvenait pas à charger le profil après connexion : elle
  demande toutes les colonnes (`select *`) alors que seules certaines colonnes
  sont lisibles (pin_hash et pin_salt volontairement masquées). La requête
  échouait donc à chaque fois.
- Par ailleurs, si la ligne de profil d'un utilisateur n'existe pas encore
  (compte créé avant la mise en place du déclencheur, ou déclencheur en
  échec), rien ne permettait de la créer : l'utilisateur restait bloqué.

2. Changements
- INSERT autorisé sur `profiles` pour `authenticated`, limité aux colonnes
  que le client fournit : id, phone, subscription_status, trial_ends_at,
  subscription_ends_at, is_admin, passe_temps, created_at.
  * `is_admin` est protégé par la politique WITH CHECK : un utilisateur ne
    peut créer que SA propre ligne (id = auth.uid()) et ne peut PAS se
    déclarer admin (is_admin doit valoir false, sauf si le déclencheur
    serveur l'a déjà positionné).
  * trial_ends_at et subscription_status prennent leurs valeurs par défaut
    (essai de 14 jours) si non fournis.
- SELECT explicite sur les mêmes colonnes (déjà en place, re-répété pour
  être sûr que l'ordre est complet après le GRANT INSERT).
- Politique RLS d'insertion : chacun ne peut créer que sa propre ligne.

3. Notes
- Aucune donnée existante n'est modifiée ; migration ré-exécutable.
- La colonne pin_hash / pin_salt reste NEVER lisible ni écrivable par les
  clients : uniquement via set_owner_pin / verify_owner_pin.
*/

GRANT INSERT (
  id, phone, subscription_status, trial_ends_at, subscription_ends_at,
  is_admin, passe_temps, created_at
) ON profiles TO authenticated;

GRANT SELECT (
  id, phone, subscription_status, trial_ends_at, subscription_ends_at,
  is_admin, passe_temps, created_at
) ON profiles TO authenticated;

DROP POLICY IF EXISTS "insert_own_profile" ON profiles;
CREATE POLICY "insert_own_profile" ON profiles
  FOR INSERT TO authenticated
  WITH CHECK (
    id = auth.uid()
    AND is_admin = false
  );
