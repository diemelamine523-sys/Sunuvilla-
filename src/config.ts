// Configuration SunuVilla
// Le patron (administrateur) est le compte inscrit avec ce numéro.
// Il est gratuit à vie et voit l'onglet "Admin".

export const ADMIN_PHONE = '764066240';

// Numéros affichés sur l'écran de paiement (abonnement expiré).
export const WAVE_NUMBER = '764066240';
export const ORANGE_MONEY_NUMBER = '764066240';

// WhatsApp assistance (aide / preuve de paiement) — format international sans +
export const SUPPORT_WHATSAPP = '221764066240';

// Tarif mensuel en FCFA
export const SUBSCRIPTION_PRICE = 5000;

// Code PIN secret à 4 chiffres protégeant l'ouverture de l'espace Patron.
// Modifiable ici (4 chiffres).
export const ADMIN_PIN = '1234';

// Retourne true si l'identifiant correspond au patron (764066240),
// avec ou sans l'indicatif +221, espaces/tirets ignorés.
export function isPatronIdentifier(identifier: string): boolean {
  let digits = identifier.replace(/\D/g, '');
  if (digits.startsWith('00221')) digits = digits.slice(5);
  else if (digits.startsWith('221')) digits = digits.slice(3);
  return digits === ADMIN_PHONE;
}
