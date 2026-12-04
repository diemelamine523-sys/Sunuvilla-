/*
# SunuVilla — Abonnements, essai gratuit et espace administrateur

## Description
Ajoute la gestion des abonnements avec essai gratuit de 14 jours, un écran de
blocage pour les comptes expirés/suspendus, et un espace administrateur secret.

## 1. Nouvelle table: profiles
- id (uuid PK, FK auth.users), phone, subscription_status, trial_ends_at,
  subscription_ends_at, is_admin, created_at

## 2. Trigger handle_new_user
- Crée un profil automatiquement à l'inscription (trial 14j).

## 3. Fonctions admin SECURITY DEFINER
- admin_list_users, admin_activate_user, admin_suspend_user.
- Vérifient is_admin. EXECUTE révoqué pour anon/PUBLIC.

## 4. Sécurité
- RLS activée, SELECT limité à sa propre ligne.
- Pas d'INSERT/UPDATE/DELETE direct pour authenticated sur profiles.

## Note
770000000 est un PLACEHOLDER à remplacer par votre vrai numéro.
*/

CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  phone text,
  subscription_status text NOT NULL DEFAULT 'trial',
  trial_ends_at timestamptz NOT NULL DEFAULT (now() + interval '14 days'),
  subscription_ends_at timestamptz,
  is_admin boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON profiles TO authenticated;

DROP POLICY IF EXISTS "select_own_profile" ON profiles;
CREATE POLICY "select_own_profile" ON profiles
  FOR SELECT TO authenticated USING (auth.uid() = id);

-- Trigger: auto-create profile on signup
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
DROP FUNCTION IF EXISTS handle_new_user();

CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_phone text;
  v_admin_phone text := '770000000';
BEGIN
  IF NEW.email ~ '^[0-9]+@sunuvilla\.sn$' THEN
    v_phone := split_part(NEW.email, '@', 1);
  END IF;

  INSERT INTO profiles (id, phone, is_admin, subscription_status, trial_ends_at)
  VALUES (
    NEW.id,
    v_phone,
    (v_phone = v_admin_phone),
    'trial',
    now() + interval '14 days'
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_user();

-- Admin functions
DROP FUNCTION IF EXISTS admin_list_users();
CREATE OR REPLACE FUNCTION admin_list_users()
RETURNS TABLE (
  user_id uuid,
  user_email text,
  user_phone text,
  user_status text,
  user_trial_ends timestamptz,
  user_sub_ends timestamptz,
  user_is_admin boolean,
  user_created timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.is_admin = true) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  RETURN QUERY
  SELECT
    p.id::uuid,
    u.email::text,
    p.phone::text,
    p.subscription_status::text,
    p.trial_ends_at::timestamptz,
    p.subscription_ends_at::timestamptz,
    p.is_admin::boolean,
    p.created_at::timestamptz
  FROM profiles p
  JOIN auth.users u ON u.id = p.id
  ORDER BY p.created_at DESC;
END;
$$;

DROP FUNCTION IF EXISTS admin_activate_user(uuid);
CREATE OR REPLACE FUNCTION admin_activate_user(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.is_admin = true) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  UPDATE profiles
  SET subscription_status = 'active',
      subscription_ends_at = GREATEST(now(), COALESCE(subscription_ends_at, now())) + interval '30 days'
  WHERE id = p_user_id;
END;
$$;

DROP FUNCTION IF EXISTS admin_suspend_user(uuid);
CREATE OR REPLACE FUNCTION admin_suspend_user(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.is_admin = true) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  UPDATE profiles
  SET subscription_status = 'suspended'
  WHERE id = p_user_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION admin_list_users() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION admin_list_users() TO authenticated;

REVOKE EXECUTE ON FUNCTION admin_activate_user(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION admin_activate_user(uuid) TO authenticated;

REVOKE EXECUTE ON FUNCTION admin_suspend_user(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION admin_suspend_user(uuid) TO authenticated;

-- Backfill profiles for existing auth.users
INSERT INTO profiles (id, phone, is_admin, subscription_status, trial_ends_at, subscription_ends_at)
SELECT
  u.id,
  CASE WHEN u.email ~ '^[0-9]+@sunuvilla\.sn$' THEN split_part(u.email, '@', 1) ELSE NULL END,
  (u.email = '770000000@sunuvilla.sn'),
  'trial',
  u.created_at + interval '14 days',
  NULL
FROM auth.users u
LEFT JOIN profiles p ON p.id = u.id
WHERE p.id IS NULL
ON CONFLICT (id) DO NOTHING;

-- Ensure admin has active subscription
UPDATE profiles
SET is_admin = true,
    subscription_status = 'active',
    subscription_ends_at = now() + interval '100 years'
WHERE phone = '770000000';
