/*
# Sécurisation de la fonction de création de profil

handle_new_user est une fonction de déclencheur (trigger) : elle s'exécute
automatiquement à la création d'un compte. Elle ne doit jamais être appelable
directement via l'API. On révoque EXECUTE à PUBLIC (donc anon et authenticated).
Le déclencheur continue de fonctionner normalement.
*/

REVOKE EXECUTE ON FUNCTION handle_new_user() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION handle_new_user() FROM anon;
REVOKE EXECUTE ON FUNCTION handle_new_user() FROM authenticated;
