/*
# Photos de pièce d'identité (CNI / Passeport) sur les réservations

1. Modifications de tables
- `reservations` : deux nouvelles colonnes de texte, toutes deux NULLABLE
  (la photo est facultative) :
  * `id_card_front` — chemin du fichier de la photo Recto dans le stockage.
  * `id_card_back`  — chemin du fichier de la photo Verso dans le stockage.
  On stocke le chemin (et non l'URL) : les fichiers restent dans un
  compartiment privé et ne sont consultables qu'en lien signé à durée limitée.
2. Nouveau compartiment de stockage
- `identity-docs` : compartiment PRIVÉ (aucune URL publique possible),
  limité aux images JPEG/PNG/WebP et à 5 Mo par fichier.
3. Sécurité du stockage
- Structure de dossiers : `identity-docs/<user_id>/<reservation_id>/recto|verso.jpg`
  → chaque gérant ne peut écrire et lire que dans son propre dossier
  (vérifié par auth.uid() sur la structure du chemin).
- 4 politiques sur storage.objects : lire, créer, remplacer, supprimer
  uniquement dans `<auth.uid()>/...`.
4. Notes
- Migration non destructive ; aucune donnée existante n'est modifiée.
*/

ALTER TABLE reservations
  ADD COLUMN IF NOT EXISTS id_card_front text,
  ADD COLUMN IF NOT EXISTS id_card_back text;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('identity-docs', 'identity-docs', false, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE
  SET public = false,
      file_size_limit = 5242880,
      allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];

DROP POLICY IF EXISTS "identity_docs_select_own" ON storage.objects;
CREATE POLICY "identity_docs_select_own" ON storage.objects
FOR SELECT TO authenticated
USING (
  bucket_id = 'identity-docs'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

DROP POLICY IF EXISTS "identity_docs_insert_own" ON storage.objects;
CREATE POLICY "identity_docs_insert_own" ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'identity-docs'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

DROP POLICY IF EXISTS "identity_docs_update_own" ON storage.objects;
CREATE POLICY "identity_docs_update_own" ON storage.objects
FOR UPDATE TO authenticated
USING (
  bucket_id = 'identity-docs'
  AND (storage.foldername(name))[1] = auth.uid()::text
)
WITH CHECK (
  bucket_id = 'identity-docs'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

DROP POLICY IF EXISTS "identity_docs_delete_own" ON storage.objects;
CREATE POLICY "identity_docs_delete_own" ON storage.objects
FOR DELETE TO authenticated
USING (
  bucket_id = 'identity-docs'
  AND (storage.foldername(name))[1] = auth.uid()::text
);
