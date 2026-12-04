/*
# SunuVilla — Schéma de base de données

Application de gestion de villas et studios meublés au Sénégal.
Chaque gérant (utilisateur authentifié) voit uniquement ses propres données.

1. Nouvelles tables
- `villas` : logements du gérant (nom + prix par nuit en FCFA).
  - id (uuid PK), user_id (propriétaire), name, price_per_night (FCFA), created_at.
- `reservations` : réservations liées à une villa.
  - id, user_id, villa_id (FK villas), client_name, client_phone (WhatsApp),
    arrival_date, departure_date, total_price, advance_paid, payment_method,
    created_at.
- `electricity_readings` : relevés Senelec/Woyofal (index arrivée/départ, prix kWh).
  - id, user_id, villa_id, index_arrival, index_departure, kwh_price,
    consumption, amount, created_at.
- `cleaning_tasks` : tâches de ménage/piscine (Fait / À faire).
  - id, user_id, villa_id, title, status ('todo'/'done'), due_date, created_at.

2. Sécurité
- RLS activée sur toutes les tables.
- GRANT CRUD à `authenticated` uniquement (application avec connexion).
- 4 politiques par table (SELECT/INSERT/UPDATE/DELETE) limitées au propriétaire
  via `auth.uid() = user_id`.
- `user_id` a `DEFAULT auth.uid()` pour que les insertions côté client réussissent
  même si le champ n'est pas explicitement fourni.
- Suppression en cascade : supprimer une villa supprime ses réservations,
  relevés et tâches liés.
*/

CREATE TABLE IF NOT EXISTS villas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  price_per_night integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  villa_id uuid NOT NULL REFERENCES villas(id) ON DELETE CASCADE,
  client_name text NOT NULL,
  client_phone text NOT NULL,
  arrival_date date NOT NULL,
  departure_date date NOT NULL,
  total_price integer NOT NULL DEFAULT 0,
  advance_paid integer NOT NULL DEFAULT 0,
  payment_method text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS electricity_readings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  villa_id uuid REFERENCES villas(id) ON DELETE CASCADE,
  index_arrival integer NOT NULL DEFAULT 0,
  index_departure integer NOT NULL DEFAULT 0,
  kwh_price integer NOT NULL DEFAULT 0,
  consumption integer NOT NULL DEFAULT 0,
  amount integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS cleaning_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  villa_id uuid REFERENCES villas(id) ON DELETE CASCADE,
  title text NOT NULL,
  status text NOT NULL DEFAULT 'todo',
  due_date date,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE villas ENABLE ROW LEVEL SECURITY;
ALTER TABLE reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE electricity_readings ENABLE ROW LEVEL SECURITY;
ALTER TABLE cleaning_tasks ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON villas TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON reservations TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON electricity_readings TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON cleaning_tasks TO authenticated;

-- villas policies
DROP POLICY IF EXISTS "select_own_villas" ON villas;
CREATE POLICY "select_own_villas" ON villas FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_villas" ON villas;
CREATE POLICY "insert_own_villas" ON villas FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_villas" ON villas;
CREATE POLICY "update_own_villas" ON villas FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_villas" ON villas;
CREATE POLICY "delete_own_villas" ON villas FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

-- reservations policies
DROP POLICY IF EXISTS "select_own_reservations" ON reservations;
CREATE POLICY "select_own_reservations" ON reservations FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_reservations" ON reservations;
CREATE POLICY "insert_own_reservations" ON reservations FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_reservations" ON reservations;
CREATE POLICY "update_own_reservations" ON reservations FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_reservations" ON reservations;
CREATE POLICY "delete_own_reservations" ON reservations FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

-- electricity_readings policies
DROP POLICY IF EXISTS "select_own_electricity" ON electricity_readings;
CREATE POLICY "select_own_electricity" ON electricity_readings FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_electricity" ON electricity_readings;
CREATE POLICY "insert_own_electricity" ON electricity_readings FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_electricity" ON electricity_readings;
CREATE POLICY "update_own_electricity" ON electricity_readings FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_electricity" ON electricity_readings;
CREATE POLICY "delete_own_electricity" ON electricity_readings FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

-- cleaning_tasks policies
DROP POLICY IF EXISTS "select_own_cleaning" ON cleaning_tasks;
CREATE POLICY "select_own_cleaning" ON cleaning_tasks FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_cleaning" ON cleaning_tasks;
CREATE POLICY "insert_own_cleaning" ON cleaning_tasks FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_cleaning" ON cleaning_tasks;
CREATE POLICY "update_own_cleaning" ON cleaning_tasks FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_cleaning" ON cleaning_tasks;
CREATE POLICY "delete_own_cleaning" ON cleaning_tasks FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_villas_user_id ON villas(user_id);
CREATE INDEX IF NOT EXISTS idx_reservations_user_id ON reservations(user_id);
CREATE INDEX IF NOT EXISTS idx_reservations_villa_id ON reservations(villa_id);
CREATE INDEX IF NOT EXISTS idx_reservations_dates ON reservations(arrival_date, departure_date);
CREATE INDEX IF NOT EXISTS idx_electricity_user_id ON electricity_readings(user_id);
CREATE INDEX IF NOT EXISTS idx_cleaning_user_id ON cleaning_tasks(user_id);
