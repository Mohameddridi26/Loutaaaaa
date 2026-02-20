export interface Reservation {
  id: string;
  membreId: string;
  membreNom?: string; // Nom du membre (pour affichage admin)
  seanceId: string;
  dateReservation: string; // Date de la réservation (quand le membre a réservé)
  dateSeance: string; // Date de la séance réservée
  heureDebut: string;
  heureFin: string;
  activite: string;
  coach: string;
  salle: string;
  present?: boolean; // État de présence (undefined = pas encore marqué, true = présent, false = absent)
}

export const reservationsMock: Reservation[] = [];
