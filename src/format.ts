export function formatFCFA(amount: number): string {
  return new Intl.NumberFormat('fr-FR', {
    maximumFractionDigits: 0,
  }).format(amount) + ' FCFA';
}

export function formatDate(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function todayStr(): string {
  return new Date().toISOString().split('T')[0];
}

export function monthStartStr(): string {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().split('T')[0];
}

export function isSameDay(a: string, b: string): boolean {
  return a === b;
}

export function dateInRange(date: string, start: string, end: string): boolean {
  const d = new Date(date + 'T00:00:00').getTime();
  const s = new Date(start + 'T00:00:00').getTime();
  const e = new Date(end + 'T00:00:00').getTime();
  return d >= s && d <= e;
}

export function nightsBetween(arrival: string, departure: string): number {
  const a = new Date(arrival + 'T00:00:00').getTime();
  const d = new Date(departure + 'T00:00:00').getTime();
  return Math.max(0, Math.round((d - a) / (1000 * 60 * 60 * 24)));
}

export function daysUntil(dateStr: string): number {
  const target = new Date(dateStr).getTime();
  const now = Date.now();
  return Math.ceil((target - now) / (1000 * 60 * 60 * 24));
}

export function formatPhoneDisplay(phone: string): string {
  // Format Senegalese: 77 123 45 67
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 9) {
    return `${digits.slice(0, 2)} ${digits.slice(2, 5)} ${digits.slice(5, 7)} ${digits.slice(7, 9)}`;
  }
  return phone;
}

export function formatPhoneForWhatsApp(phone: string): string {
  // Remove spaces, dashes, parentheses; keep leading + and digits
  let cleaned = phone.replace(/[\s\-().]/g, '');
  // If it starts with 00, replace with +
  if (cleaned.startsWith('00')) {
    cleaned = '+' + cleaned.slice(2);
  }
  // If no country code, assume Senegal (+221)
  if (!cleaned.startsWith('+') && cleaned.length <= 9) {
    cleaned = '+221' + cleaned.replace(/^0/, '');
  }
  // wa.me doesn't want the +
  return cleaned.replace(/^\+/, '');
}

// Badge automatique d'une réservation :
// - nuitée : "FINI" dès que la date de départ est passée
// - passe-temps : "FINI" dès que l'heure de sortie du jour est passée
export type BookingStatus = 'a_venir' | 'en_cours' | 'fini';

export function bookingStatus(r: {
  booking_type?: string;
  arrival_date: string;
  departure_date: string;
  exit_time?: string | null;
}): BookingStatus {
  const today = todayStr();
  if (r.booking_type === 'passe_temps') {
    const exit = r.exit_time || '23:59';
    const endOfDay = new Date(`${r.arrival_date}T${exit}:00`).getTime();
    const now = Date.now();
    if (now < new Date(`${r.arrival_date}T00:00:00`).getTime()) return 'a_venir';
    if (now > endOfDay) return 'fini';
    return 'en_cours';
  }
  if (r.arrival_date > today) return 'a_venir';
  if (r.departure_date < today) return 'fini';
  return 'en_cours';
}

// Deux créneaux se chevauchent-ils ? (dates + heures optionnelles)
export function slotsOverlap(
  aStart: string, aEnd: string, aEntry?: string | null, aExit?: string | null,
  bStart?: string, bEnd?: string, bEntry?: string | null, bExit?: string | null,
): boolean {
  // Même jour pour les passe-temps : compare les heures
  if (aStart === aEnd && bStart && bEnd && bStart === bEnd) {
    if (aStart !== bStart) return false;
    const aIn = (aEntry || '00:00').slice(0, 5);
    const aOut = (aExit || '23:59').slice(0, 5);
    const bIn = (bEntry || '00:00').slice(0, 5);
    const bOut = (bExit || '23:59').slice(0, 5);
    return aIn < bOut && bIn < aOut;
  }
  // Sinon : chevauchement de plages de dates [start, end]
  return aStart <= (bEnd ?? '') && (bStart ?? '') <= aEnd;
}
