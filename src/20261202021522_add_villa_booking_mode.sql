/*
# Mode de séjour par logement (Nuitée / Passe-temps / Les deux)

1. Modifications de tables
- `villas` : nouvelle colonne `booking_mode` (texte, NOT NULL, défaut 'nuit').
  Valeurs possibles :
  * 'nuit'        → le logement est loué en nuitée/séjour uniquement.
  * 'passe_temps' → le logement est loué en passe-temps uniquement (heures).
  * 'both'        → le gérant propose les deux formules.
  Ajout d'une contrainte CHECK pour limiter aux 3 valeurs.
2. Migration des données existantes
- Les logements déjà créés avec l'option passe-temps active passent en 'both'
  (ils proposaient déjà nuitée + passe-temps). Les autres restent 'nuit'.
3. Sécurité
- Aucun changement : la table villas garde ses politiques RLS par gérant et
  ses droits déjà accordés au rôle authenticated (la nouvelle colonne est
  couverte par les droits existants).
4. Notes
- Migration non destructive et ré-exécutable (IF NOT EXISTS / WHERE).
*/

ALTER TABLE villas ADD COLUMN IF NOT EXISTS booking_mode text NOT NULL DEFAULT 'nuit';

UPDATE villas
SET booking_mode = 'both'
WHERE passe_temps_enabled = true
  AND booking_mode = 'nuit';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'villas_booking_mode_check'
  ) THEN
    ALTER TABLE villas
      ADD CONSTRAINT villas_booking_mode_check
      CHECK (booking_mode IN ('nuit', 'passe_temps', 'both'));
  END IF;
END $$;
