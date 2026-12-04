/*
# Suppression d'un compte gérant par le patron

1. Nouvelle fonction
- `admin_delete_user(p_user_id uuid)` : supprime définitivement un compte
  gérant (utilisateur d'authentification + profil + toutes ses données :
  logements, réservations, relevés d'électricité, tâches de ménage, appareils).
  La suppression de la ligne dans auth.users déclenche les cascades
  (ON DELETE CASCADE) déjà en place sur toutes les tables de l'application.
2. Sécurité
- Fonction SECURITY DEFINER (nécessaire pour toucher auth.users).
- Vérifie à l'intérieur que l'appelant est bien le patron
  (profiles.is_admin = true pour auth.uid()).
- Interdit au patron de supprimer son propre compte.
- EXECUTE révoqué à PUBLIC et anon, accordé uniquement à authenticated
  (la vérification interne fait le reste).
3. Notes
- Action irréversible : destinée aux comptes de test et gérants inactifs.
*/

CREATE OR REPLACE FUNCTION admin_delete_user(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid() AND is_admin = true
  ) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  IF p_user_id = auth.uid() THEN
    RAISE EXCEPTION 'Impossible de supprimer son propre compte';
  END IF;

  DELETE FROM auth.users WHERE id = p_user_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION admin_delete_user(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION admin_delete_user(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION admin_delete_user(uuid) TO authenticated;
