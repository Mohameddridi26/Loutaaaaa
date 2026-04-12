import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from "react";
import type { Reservation } from "@/lib/reservations";
import { api, getToken } from "@/lib/api";

interface ReservationsContextType {
  reservations: Reservation[];
  setReservations: React.Dispatch<React.SetStateAction<Reservation[]>>;
  loading: boolean;
  error: string | null;
  refetch: (params?: { user_id?: string; seance_id?: string }) => Promise<void>;
  ajouterReservation: (reservation: Reservation) => void;
  annulerReservation: (reservationId: string) => void;
  reserverSeance: (seanceId: string) => Promise<{ success: boolean; message?: string }>;
  annulerReservationApi: (reservationId: string) => Promise<{ success: boolean; message?: string }>;
  getReservationsMembre: (membreId: string) => Reservation[];
  getReservationsSeance: (seanceId: string) => Reservation[];
  membreEstInscrit: (membreId: string, seanceId: string) => boolean;
}

const ReservationsContext = createContext<ReservationsContextType | undefined>(undefined);

function toTimeStr(v: string | Date | null | undefined): string {
  if (v == null) return "00:00";
  const s = typeof v === "string" ? v : v instanceof Date ? v.toTimeString().slice(0, 8) : "";
  return s.length >= 5 ? s.slice(0, 5) : s;
}

function mapApiToReservation(r: Record<string, unknown>): Reservation {
  const dateSeance = r.date_seance;
  return {
    id: String(r.id ?? ""),
    membreId: String(r.user_id ?? ""),
    membreNom: r.membre_nom != null ? String(r.membre_nom) : undefined,
    seanceId: String(r.seance_id ?? ""),
    dateReservation: typeof r.date_reservation === "string" ? r.date_reservation.slice(0, 10) : "",
    dateSeance: typeof dateSeance === "string" ? dateSeance.slice(0, 10) : "",
    heureDebut: toTimeStr(r.heure_debut as string),
    heureFin: toTimeStr(r.heure_fin as string),
    activite: String(r.activite ?? ""),
    coach: String(r.coach_nom ?? ""),
    salle: String(r.salle ?? ""),
    present: r.present as boolean | undefined,
  };
}

export const ReservationsProvider = ({ children }: { children: ReactNode }) => {
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async (params?: { user_id?: string; seance_id?: string }) => {
    if (!getToken()) {
      setReservations([]);
      setError(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const searchParams = new URLSearchParams();
      if (params?.user_id) searchParams.set("user_id", params.user_id);
      if (params?.seance_id) searchParams.set("seance_id", params.seance_id);
      const qs = searchParams.toString();
      const url = qs ? `/api/reservations?${qs}` : "/api/reservations";
      const data = await api.get<{ reservations: unknown[] }>(url);
      if (data.success && Array.isArray(data.reservations)) {
        setReservations(data.reservations.map((r: Record<string, unknown>) => mapApiToReservation(r)));
      }
    } catch (err) {
      setReservations([]);
      setError(err instanceof Error ? err.message : "Erreur chargement réservations");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refetch();
  }, [refetch]);

  const ajouterReservation = useCallback((reservation: Reservation) => {
    setReservations((prev) => [...prev, reservation]);
  }, []);

  const annulerReservation = useCallback((reservationId: string) => {
    setReservations((prev) => prev.filter((r) => r.id !== reservationId));
  }, []);

  const reserverSeance = useCallback(async (seanceId: string): Promise<{ success: boolean; message?: string }> => {
    try {
      const data = await api.post<{ success: boolean; message?: string }>("/api/reservations", { seance_id: seanceId });
      if (data.success) {
        await refetch();
        return { success: true };
      }
      return { success: false, message: data.message ?? "Erreur" };
    } catch (err: unknown) {
      const e = err as { data?: { message?: string }; message?: string };
      const msg = e?.data?.message ?? e?.message ?? "Impossible de réserver.";
      return { success: false, message: msg };
    }
  }, [refetch]);

  const annulerReservationApi = useCallback(async (reservationId: string): Promise<{ success: boolean; message?: string }> => {
    try {
      await api.delete(`/api/reservations/${reservationId}`);
      await refetch();
      return { success: true };
    } catch (err: unknown) {
      const e = err as { data?: { message?: string }; message?: string };
      const msg = e?.data?.message ?? e?.message ?? "Impossible d'annuler.";
      return { success: false, message: msg };
    }
  }, [refetch]);

  const getReservationsMembre = useCallback(
    (membreId: string) => reservations.filter((r) => r.membreId === membreId),
    [reservations]
  );

  const getReservationsSeance = useCallback(
    (seanceId: string) => reservations.filter((r) => r.seanceId === seanceId),
    [reservations]
  );

  const membreEstInscrit = useCallback(
    (membreId: string, seanceId: string) =>
      reservations.some((r) => r.membreId === membreId && r.seanceId === seanceId),
    [reservations]
  );

  return (
    <ReservationsContext.Provider
      value={{
        reservations,
        setReservations,
        loading,
        error,
        refetch,
        ajouterReservation,
        annulerReservation,
        reserverSeance,
        annulerReservationApi,
        getReservationsMembre,
        getReservationsSeance,
        membreEstInscrit,
      }}
    >
      {children}
    </ReservationsContext.Provider>
  );
};

export const useReservations = () => {
  const context = useContext(ReservationsContext);
  if (context === undefined) {
    throw new Error("useReservations must be used within a ReservationsProvider");
  }
  return context;
};
