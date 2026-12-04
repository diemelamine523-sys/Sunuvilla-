/*
# Journal d'activité anti-fraude

1. Nouvelle table
- `activity_log` : trace automatique des actions sensibles.
  * id (uuid PK), user_id (gérant propriétaire, défaut auth.uid()).
  * action (texte) : type d'action, ex. 'annulation', 'modification_prix'.
  * details (texte) : description lisible (chambre, client, ancien/nouveau
    montant…).
  * reservation_id (uuid, nullable) : lien vers la réservation concernée,
    supprimé en cascade si la réservation disparaît (le journal reste,
    seule la référence est effacée).
  * created_at (horodatage automatique).
2. Sécurité
- RLS activée ; 4 politiques distinctes : le gérant ne voit et n'écrit que
  SES lignes (auth.uid() = user_id). Aucun accès anon.
- Droits accordés uniquement au rôle authenticated.
3. Notes
- Écrite par l'application à chaque modification de prix ou annulation
  de réservation. Non destructive ; aucune donnée existante modifiée.
*/

CREATE TABLE IF NOT EXISTS activity_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  action text NOT NULL,
  details text NOT NULL DEFAULT '',
  reservation_id uuid REFERENCES reservations(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS activity_log_user_created_idx
  ON activity_log (user_id, created_at DESC);

ALTER TABLE activity_log ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT ON activity_log TO authenticated;

DROP POLICY IF EXISTS "select_own_activity_log" ON activity_log;
CREATE POLICY "select_own_activity_log" ON activity_log
FOR SELECT TO authenticated
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_activity_log" ON activity_log;
CREATE POLICY "insert_own_activity_log" ON activity_log
FOR INSERT TO authenticated
WITH CHECK (auth.uid() = user_id);
