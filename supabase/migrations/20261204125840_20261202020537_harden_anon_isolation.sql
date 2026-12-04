/*
# Renforcement de l'isolation des données — suppression des accès anonymes

## Objectif
Garantir que seuls les comptes connectés (gérants authentifiés) peuvent
toucher aux données. Le rôle `anon` (visiteur non connecté) ne doit avoir
AUCUN privilège sur les tables métier.

## Changements
1. REVOKE ALL (SELECT/INSERT/UPDATE/DELETE) sur les 8 tables publiques pour `anon`.
2. `app_config` : retrait des privilèges INSERT/UPDATE/DELETE à `authenticated`
   (lecture seule pour les clients ; l'écriture passe par la fonction admin).
   Retrait aussi du DELETE sur `profiles` pour `authenticated` (jamais utilisé,
   la suppression de compte ne passe pas par cette table).
3. `service_role` conserve l'accès complet (nécessaire aux fonctions serveur).

## Impact
- Aucun changement visible dans l'application : toutes les requêtes partent
  déjà d'une session connectée.
- Les visiteurs non connectés ne peuvent plus tenter la moindre opération.
*/

REVOKE ALL ON villas FROM anon;
REVOKE ALL ON reservations FROM anon;
REVOKE ALL ON electricity_readings FROM anon;
REVOKE ALL ON cleaning_tasks FROM anon;
REVOKE ALL ON profiles FROM anon;
REVOKE ALL ON authorized_devices FROM anon;
REVOKE ALL ON device_requests FROM anon;
REVOKE ALL ON app_config FROM anon;

-- app_config en lecture seule pour les gérants (écriture via fonction admin)
REVOKE INSERT, UPDATE, DELETE ON app_config FROM authenticated;

-- profiles : pas de suppression directe par le client
REVOKE DELETE ON profiles FROM authenticated;

GRANT SELECT ON app_config TO authenticated;
GRANT SELECT ON profiles TO authenticated;
