/*
# Codes PIN séparés : PIN Super-Admin et PIN de chaque auberge

1. PIN de l'auberge (sur profiles)
- Nouvelles colonnes `pin_hash` et `pin_salt` (texte, NULLABLE) sur `profiles` :
  le code PIN à 4 chiffres choisi par le Patron de l'établissement. Stocké
  HACHÉ (SHA-256 + sel) — jamais en clair.
- NULL = pas encore de PIN configuré (l'application l'exigera à la première
  action sensible).
- Le gérant ne peut pas le lire ni l'écrire directement : lecture et
  modification uniquement via les fonctions sécurisées ci-dessous.
2. PIN Super-Admin (dans app_config)
- Clé 'super_admin_pin_hash' : code PIN du créateur, utilisé UNIQUEMENT sur
  l'URL secrète /admin-sunuvilla. Stocké haché ; absent = pas encore créé.
- Clé 'super_admin_pin_salt' : sel aléatoire dédié.
3. Nouvelles fonctions SECURITY DEFINER
- `verify_owner_pin(p_pin text)` → boolean : vérifie le PIN de l'auberge de
  l'appelant (auth.uid()). Retourne false si aucun PIN configuré.
- `set_owner_pin(p_pin text)` : définit/modifie le PIN de l'auberge de
  l'appelant (4 chiffres exigés).
- `superadmin_pin_exists()` → boolean, `verify_superadmin_pin(p_pin)`,
  `set_superadmin_pin(p_pin)` (première configuration uniquement) et
  `change_superadmin_pin(old, new)` (modification vérifiée).
4. Sécurité
- Tous les PIN sont hachés (SHA-256 + sel via pgcrypto). Aucun PIN en clair,
  aucune fonction de lecture du hash exposée aux clients.
- Format 4 chiffres vérifié dans chaque fonction de définition.
5. Notes
- Migration non destructive ; encode() est une fonction du cœur Postgres,
  digest()/gen_random_bytes() vivent dans le schéma "extensions".
*/

CREATE EXTENSION IF NOT EXISTS pgcrypto;

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS pin_hash text;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS pin_salt text;

INSERT INTO app_config (key, value)
VALUES ('super_admin_pin_salt', encode(extensions.gen_random_bytes(16), 'hex'::text))
ON CONFLICT (key) DO NOTHING;

-- ---------- PIN de l'auberge ----------

CREATE OR REPLACE FUNCTION verify_owner_pin(p_pin text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_hash text;
  v_salt text;
BEGIN
  SELECT pin_hash, pin_salt INTO v_hash, v_salt
  FROM profiles WHERE id = auth.uid();

  IF v_hash IS NULL OR v_salt IS NULL THEN
    RETURN false;
  END IF;

  RETURN v_hash = encode(digest(v_salt || p_pin, 'sha256'::text), 'hex'::text);
END;
$$;

CREATE OR REPLACE FUNCTION set_owner_pin(p_pin text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_salt text;
BEGIN
  IF p_pin !~ '^\d{4}$' THEN
    RAISE EXCEPTION 'Le code PIN doit contenir exactement 4 chiffres';
  END IF;

  SELECT pin_salt INTO v_salt FROM profiles WHERE id = auth.uid();
  IF v_salt IS NULL THEN
    v_salt := encode(gen_random_bytes(16), 'hex'::text);
  END IF;

  UPDATE profiles
  SET pin_hash = encode(digest(v_salt || p_pin, 'sha256'::text), 'hex'::text),
      pin_salt = v_salt
  WHERE id = auth.uid();
END;
$$;

-- ---------- PIN Super-Admin ----------

CREATE OR REPLACE FUNCTION superadmin_pin_exists()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM app_config WHERE key = 'super_admin_pin_hash');
$$;

CREATE OR REPLACE FUNCTION verify_superadmin_pin(p_pin text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_hash text;
  v_salt text;
BEGIN
  SELECT value INTO v_hash FROM app_config WHERE key = 'super_admin_pin_hash';
  SELECT value INTO v_salt FROM app_config WHERE key = 'super_admin_pin_salt';

  IF v_hash IS NULL OR v_salt IS NULL THEN
    RETURN false;
  END IF;

  RETURN v_hash = encode(digest(v_salt || p_pin, 'sha256'::text), 'hex'::text);
END;
$$;

CREATE OR REPLACE FUNCTION set_superadmin_pin(p_pin text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_salt text;
BEGIN
  IF p_pin !~ '^\d{4}$' THEN
    RAISE EXCEPTION 'Le code PIN doit contenir exactement 4 chiffres';
  END IF;

  IF EXISTS (SELECT 1 FROM app_config WHERE key = 'super_admin_pin_hash') THEN
    RAISE EXCEPTION 'Le PIN Super-Admin est déjà configuré';
  END IF;

  SELECT value INTO v_salt FROM app_config WHERE key = 'super_admin_pin_salt';

  INSERT INTO app_config (key, value, updated_at)
  VALUES ('super_admin_pin_hash', encode(digest(v_salt || p_pin, 'sha256'::text), 'hex'::text), now());
END;
$$;

CREATE OR REPLACE FUNCTION change_superadmin_pin(p_old_pin text, p_new_pin text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_salt text;
BEGIN
  IF p_new_pin !~ '^\d{4}$' THEN
    RAISE EXCEPTION 'Le code PIN doit contenir exactement 4 chiffres';
  END IF;

  IF NOT verify_superadmin_pin(p_old_pin) THEN
    RAISE EXCEPTION 'Ancien code PIN incorrect';
  END IF;

  SELECT value INTO v_salt FROM app_config WHERE key = 'super_admin_pin_salt';

  UPDATE app_config
  SET value = encode(digest(v_salt || p_new_pin, 'sha256'::text), 'hex'::text),
      updated_at = now()
  WHERE key = 'super_admin_pin_hash';
END;
$$;

-- ---------- Droits ----------

REVOKE EXECUTE ON FUNCTION verify_owner_pin(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION verify_owner_pin(text) TO authenticated;
REVOKE EXECUTE ON FUNCTION set_owner_pin(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION set_owner_pin(text) TO authenticated;

REVOKE EXECUTE ON FUNCTION superadmin_pin_exists() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION superadmin_pin_exists() TO authenticated;
REVOKE EXECUTE ON FUNCTION verify_superadmin_pin(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION verify_superadmin_pin(text) TO authenticated;
REVOKE EXECUTE ON FUNCTION set_superadmin_pin(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION set_superadmin_pin(text) TO authenticated;
REVOKE EXECUTE ON FUNCTION change_superadmin_pin(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION change_superadmin_pin(text, text) TO authenticated;
