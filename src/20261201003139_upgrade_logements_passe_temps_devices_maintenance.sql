/*
# SunuVilla — Logements détaillés, passe-temps, électricité 2 temps, ménage horaire, appareils & maintenance

1. `villas` — fiche détaillée: property_type, district, bedrooms, capacity,
   amenities (text[]), passe_temps_enabled, passe_temps_price, notes.
2. `reservations` — booking_type (nuit|passe_temps), entry_time, exit_time.
3. `electricity_readings` — client_name, status (en_attente|termine);
   index_departure devient nullable (relevé en attente).
4. `cleaning_tasks` — scheduled_time, start_time, end_time, done_at.
5. `profiles` — passe_temps (boolean). GRANT UPDATE limité à cette colonne.
6. Nouvelle table `authorized_devices` — premier appareil = principal; les
   suivants via approbation. RLS lignes propres uniquement.
7. Nouvelle table `device_requests` — demandes de connexion avec code 4 chiffres.
8. Nouvelle table `app_config` — lecture seule pour les clients; écriture via
   admin_set_maintenance() (patron uniquement).
9. Fonctions SECURITY DEFINER: approve_device_request, deny_device_request,
   admin_set_maintenance, admin_clear_devices. EXECUTE révoqué à PUBLIC/anon.
10. Trigger handle_new_user: admin = 764066240.
11. Backfill: promotion de l'admin 764066240.
*/

-- ---------- villas ----------
ALTER TABLE villas ADD COLUMN IF NOT EXISTS property_type text NOT NULL DEFAULT 'villa';
ALTER TABLE villas ADD COLUMN IF NOT EXISTS district text;
ALTER TABLE villas ADD COLUMN IF NOT EXISTS bedrooms integer NOT NULL DEFAULT 1;
ALTER TABLE villas ADD COLUMN IF NOT EXISTS capacity integer NOT NULL DEFAULT 2;
ALTER TABLE villas ADD COLUMN IF NOT EXISTS amenities text[] NOT NULL DEFAULT '{}';
ALTER TABLE villas ADD COLUMN IF NOT EXISTS passe_temps_enabled boolean NOT NULL DEFAULT false;
ALTER TABLE villas ADD COLUMN IF NOT EXISTS passe_temps_price integer;
ALTER TABLE villas ADD COLUMN IF NOT EXISTS notes text;

-- ---------- reservations ----------
ALTER TABLE reservations ADD COLUMN IF NOT EXISTS booking_type text NOT NULL DEFAULT 'nuit';
ALTER TABLE reservations ADD COLUMN IF NOT EXISTS entry_time text;
ALTER TABLE reservations ADD COLUMN IF NOT EXISTS exit_time text;

-- ---------- electricity_readings ----------
ALTER TABLE electricity_readings ADD COLUMN IF NOT EXISTS client_name text;
ALTER TABLE electricity_readings ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'en_attente';
ALTER TABLE electricity_readings ALTER COLUMN index_departure DROP NOT NULL;

-- ---------- cleaning_tasks ----------
ALTER TABLE cleaning_tasks ADD COLUMN IF NOT EXISTS scheduled_time text;
ALTER TABLE cleaning_tasks ADD COLUMN IF NOT EXISTS start_time text;
ALTER TABLE cleaning_tasks ADD COLUMN IF NOT EXISTS end_time text;
ALTER TABLE cleaning_tasks ADD COLUMN IF NOT EXISTS done_at timestamptz;

-- ---------- profiles ----------
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS passe_temps boolean NOT NULL DEFAULT false;

REVOKE UPDATE ON profiles FROM authenticated;
GRANT UPDATE (passe_temps) ON profiles TO authenticated;
DROP POLICY IF EXISTS "update_own_passe_temps" ON profiles;
CREATE POLICY "update_own_passe_temps" ON profiles
  FOR UPDATE TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- ---------- authorized_devices ----------
CREATE TABLE IF NOT EXISTS authorized_devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  device_id text NOT NULL,
  device_name text,
  is_primary boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_authorized_devices_user_device
  ON authorized_devices(user_id, device_id);

ALTER TABLE authorized_devices ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, DELETE ON authorized_devices TO authenticated;

DROP POLICY IF EXISTS "select_own_devices" ON authorized_devices;
CREATE POLICY "select_own_devices" ON authorized_devices
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

-- Le PREMIER appareil du compte s'enregistre tout seul; ensuite via approbation
DROP POLICY IF EXISTS "insert_first_device" ON authorized_devices;
CREATE POLICY "insert_first_device" ON authorized_devices
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND NOT EXISTS (
      SELECT 1 FROM authorized_devices d WHERE d.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "delete_own_devices" ON authorized_devices;
CREATE POLICY "delete_own_devices" ON authorized_devices
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- ---------- device_requests ----------
CREATE TABLE IF NOT EXISTS device_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  device_id text NOT NULL,
  device_name text,
  code text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);

ALTER TABLE device_requests ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE ON device_requests TO authenticated;

DROP POLICY IF EXISTS "select_own_device_requests" ON device_requests;
CREATE POLICY "select_own_device_requests" ON device_requests
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_device_requests" ON device_requests;
CREATE POLICY "insert_own_device_requests" ON device_requests
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND status = 'pending'
    AND NOT EXISTS (
      SELECT 1 FROM authorized_devices d
      WHERE d.user_id = auth.uid() AND d.device_id = device_requests.device_id
    )
  );

DROP POLICY IF EXISTS "update_own_device_requests" ON device_requests;
CREATE POLICY "update_own_device_requests" ON device_requests
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- ---------- app_config ----------
CREATE TABLE IF NOT EXISTS app_config (
  key text PRIMARY KEY,
  value text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO app_config (key, value) VALUES ('maintenance_mode', 'false')
ON CONFLICT (key) DO NOTHING;

ALTER TABLE app_config ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON app_config TO authenticated;

DROP POLICY IF EXISTS "read_app_config" ON app_config;
CREATE POLICY "read_app_config" ON app_config
  FOR SELECT TO authenticated USING (true);

-- ---------- fonctions appareils (SECURITY DEFINER) ----------
CREATE OR REPLACE FUNCTION approve_device_request(p_request_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_request device_requests;
BEGIN
  SELECT * INTO v_request FROM device_requests WHERE id = p_request_id;
  IF v_request.user_id IS NULL OR v_request.user_id <> auth.uid() THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  IF v_request.status <> 'pending' THEN
    RAISE EXCEPTION 'Request already resolved';
  END IF;

  INSERT INTO authorized_devices (user_id, device_id, device_name, is_primary)
  VALUES (v_request.user_id, v_request.device_id, v_request.device_name, false)
  ON CONFLICT (user_id, device_id) DO NOTHING;

  UPDATE device_requests
  SET status = 'approved', resolved_at = now()
  WHERE id = p_request_id;
END;
$$;

CREATE OR REPLACE FUNCTION deny_device_request(p_request_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  UPDATE device_requests
  SET status = 'denied', resolved_at = now()
  WHERE id = p_request_id AND user_id = auth.uid() AND status = 'pending';
END;
$$;

REVOKE EXECUTE ON FUNCTION approve_device_request(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION approve_device_request(uuid) TO authenticated;
REVOKE EXECUTE ON FUNCTION deny_device_request(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION deny_device_request(uuid) TO authenticated;

-- ---------- trigger signup (patron 764066240) ----------
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_phone text;
  v_admin_phone text := '764066240';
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

-- ---------- maintenance (admin only) ----------
CREATE OR REPLACE FUNCTION admin_set_maintenance(p_enabled boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.is_admin = true) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  INSERT INTO app_config (key, value, updated_at)
  VALUES ('maintenance_mode', p_enabled::text, now())
  ON CONFLICT (key) DO UPDATE SET value = p_enabled::text, updated_at = now();
END;
$$;

CREATE OR REPLACE FUNCTION admin_clear_devices(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.is_admin = true) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  DELETE FROM authorized_devices WHERE user_id = p_user_id;
  DELETE FROM device_requests WHERE user_id = p_user_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION admin_set_maintenance(boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION admin_set_maintenance(boolean) TO authenticated;
REVOKE EXECUTE ON FUNCTION admin_clear_devices(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION admin_clear_devices(uuid) TO authenticated;

-- ---------- backfill admin 764066240 ----------
UPDATE profiles
SET is_admin = true,
    subscription_status = 'active',
    subscription_ends_at = now() + interval '100 years'
WHERE phone = '764066240';
