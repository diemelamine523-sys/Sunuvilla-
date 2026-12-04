export interface Villa {
  id: string;
  user_id: string;
  name: string;
  property_type: 'villa' | 'studio' | 'appartement' | 'chambre_auberge';
  district: string | null;
  bedrooms: number;
  capacity: number;
  amenities: string[];
  price_per_night: number;
  booking_mode: 'nuit' | 'passe_temps' | 'both';
  passe_temps_enabled: boolean;
  passe_temps_price: number | null;
  notes: string | null;
  created_at: string;
}

export interface Reservation {
  id: string;
  user_id: string;
  villa_id: string;
  client_name: string;
  client_phone: string;
  arrival_date: string;
  departure_date: string;
  total_price: number;
  advance_paid: number;
  payment_method: string;
  booking_type: 'nuit' | 'passe_temps';
  entry_time: string | null;
  exit_time: string | null;
  id_card_front: string | null;
  id_card_back: string | null;
  created_at: string;
}

export interface ElectricityReading {
  id: string;
  user_id: string;
  villa_id: string | null;
  client_name: string | null;
  index_arrival: number;
  index_departure: number | null;
  kwh_price: number;
  consumption: number;
  amount: number;
  status: 'en_attente' | 'termine';
  created_at: string;
}

export interface CleaningTask {
  id: string;
  user_id: string;
  villa_id: string | null;
  title: string;
  status: 'todo' | 'done';
  scheduled_time: string | null;
  start_time: string | null;
  end_time: string | null;
  done_at: string | null;
  due_date: string | null;
  created_at: string;
}

export interface Profile {
  id: string;
  phone: string | null;
  subscription_status: 'trial' | 'active' | 'suspended';
  trial_ends_at: string;
  subscription_ends_at: string | null;
  is_admin: boolean;
  passe_temps: boolean;
  created_at: string;
}

export interface ActivityLog {
  id: string;
  user_id: string;
  action: string;
  details: string;
  reservation_id: string | null;
  created_at: string;
}

export interface AdminUser {
  user_id: string;
  user_email: string;
  user_phone: string | null;
  user_status: 'trial' | 'active' | 'suspended';
  user_trial_ends: string;
  user_sub_ends: string | null;
  user_is_admin: boolean;
  user_created: string;
}

export interface DeviceRequest {
  id: string;
  user_id: string;
  device_id: string;
  device_name: string | null;
  code: string;
  status: 'pending' | 'approved' | 'denied';
  created_at: string;
  resolved_at: string | null;
}

export interface AuthorizedDevice {
  id: string;
  user_id: string;
  device_id: string;
  device_name: string | null;
  is_primary: boolean;
  created_at: string;
}

export type SubscriptionStatus = 'trial' | 'active' | 'expired' | 'suspended';

export type Tab = 'accueil' | 'villas' | 'reservations' | 'services' | 'admin';
