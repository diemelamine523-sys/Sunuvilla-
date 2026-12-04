/*
# Suppression de réservation protégée par le code PIN du patron

1. Problème corrigé
- L'annulation d'une réservation (nuitée ou passe-temps) ne pouvait être
  supprimée qu'après vérification d'un code PIN côté application. Ce contrôle
  côté navigateur est contournable : n'importe qui peut appeler la base
  directement et supprimer sans code.

2. Changements
- Nouvelle fonction SECURITY DEFINER `delete_reservation_protected` :
  * vérifie que la réservation appartient bien à l'appelant (auth.uid()) ;
  * vérifie que l'appelant a défini son code PIN (4 chiffres) — sinon erreur
    PIN_NOT_CONFIGURED ;
  * vérifie le code PIN (haché SHA-256 + sel, via verify_owner_pin) — sinon
    erreur WRONG_PIN ;
  * supprime alors la réservation.
- Le droit de suppression directe (DELETE) sur `reservations` est RETIRÉ au
  rôle authenticated : la suppression passe désormais obligatoirement par la
  fonction, donc par le code PIN. Aucune autre voie de suppression n'existe
  pour les clients.
- EXECUTE de la fonction révoqué à PUBLIC et anon, accordé à authenticated.

3. Notes
- La suppression des photos de pièce d'identité reste gérée côté application
  (compartiment privé, dossiers par utilisateur).
- Migration ré-exécutable.
*/

CREATE OR REPLACE FUNCTION delete_reservation_protected(p_reservation_id uuid, p_pin text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_owner uuid;
BEGIN
  IF p_pin IS NULL OR p_pin !~ '^\d{4}$' THEN
    RAISE EXCEPTION 'WRONG_PIN';
  END IF;

  SELECT user_id INTO v_owner FROM reservations WHERE id = p_reservation_id;
  IF v_owner IS NULL THEN
    RAISE EXCEPTION 'NOT_FOUND';
  END IF;
  IF v_owner <> auth.uid() THEN
    RAISE EXCEPTION 'NOT_AUTHORIZED';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM profiles WHERE id = auth.uid() AND pin_hash IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'PIN_NOT_CONFIGURED';
  END IF;

  IF NOT verify_owner_pin(p_pin) THEN
    RAISE EXCEPTION 'WRONG_PIN';
  END IF;

  DELETE FROM reservations WHERE id = p_reservation_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION delete_reservation_protected(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION delete_reservation_protected(uuid, text) TO authenticated;

-- La suppression directe sans code PIN n'est plus possible
REVOKE DELETE ON reservations FROM authenticated;
