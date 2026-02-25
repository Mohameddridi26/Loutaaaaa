import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from "react";
import type { Seance } from "@/lib/seances";
import { api } from "@/lib/api";

interface SeancesContextType {
  seances: Seance[];
  setSeances: React.Dispatch<React.SetStateAction<Seance[]>>;
  loading: boolean;
  error: string | null;
  refetch: (params?: { date?: string; coach_id?: string }) => Promise<void>;
  ajouterSeance: (seance: Seance) => void;
  modifierSeance: (id: string, seance: Partial<Seance>) => void;
  supprimerSeance: (id: string) => void;
}

const SeancesContext = createContext<SeancesContextType | undefined>(undefined);

function toTimeStr(v: string | Date | null | undefined): string {
  if (v == null) return "00:00";
  const s = typeof v === "string" ? v : v instanceof Date ? v.toTimeString().slice(0, 8) : "";
  return s.length >= 5 ? s.slice(0, 5) : s; // HH:MM
}

function mapApiSeanceToSeance(s: {
  id: string;
  activite: string;
  coach_id?: string;
  coach_nom?: string;
  salle: string;
  date: string | Date;
  heure_debut?: string | Date;
  heure_fin?: string | Date;
  capacite_max?: number;
  inscrits?: number;
  completee?: boolean;
}): Seance {
  const dateStr =
    typeof s.date === "string"
      ? s.date.slice(0, 10)
      : s.date instanceof Date
        ? `${s.date.getFullYear()}-${String(s.date.getMonth() + 1).padStart(2, "0")}-${String(s.date.getDate()).padStart(2, "0")}`
        : "";
  return {
    id: s.id,
    activite: (s.activite as Seance["activite"]) || "musculation",
    coach: s.coach_nom ?? s.coach_id ?? "",
    salle: s.salle ?? "",
    date: dateStr,
    heureDebut: toTimeStr(s.heure_debut),
    heureFin: toTimeStr(s.heure_fin),
    capaciteMax: s.capacite_max ?? 20,
    inscrits: s.inscrits ?? 0,
    completee: Boolean(s.completee),
    membresInscrits: [],
  };
}

export const SeancesProvider = ({ children }: { children: ReactNode }) => {
  const [seances, setSeances] = useState<Seance[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async (params?: { date?: string; coach_id?: string }) => {
    setLoading(true);
    setError(null);
    try {
      const searchParams = new URLSearchParams();
      if (params?.date) searchParams.set("date", params.date);
      if (params?.coach_id) searchParams.set("coach_id", params.coach_id);
      const qs = searchParams.toString();
      const url = qs ? `/api/seances?${qs}` : "/api/seances";
      const data = await api.get<{ seances: unknown[] }>(url);
      if (data.success && Array.isArray(data.seances)) {
        setSeances(data.seances.map((s: Record<string, unknown>) => mapApiSeanceToSeance(s as Parameters<typeof mapApiSeanceToSeance>[0])));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur chargement séances");
      setSeances([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refetch();
  }, [refetch]);

  const ajouterSeance = useCallback((seance: Seance) => {
    setSeances((prev) => [...prev, seance]);
  }, []);

  const modifierSeance = useCallback((id: string, seance: Partial<Seance>) => {
    setSeances((prev) => prev.map((s) => (s.id === id ? { ...s, ...seance } : s)));
  }, []);

  const supprimerSeance = useCallback((id: string) => {
    setSeances((prev) => prev.filter((s) => s.id !== id));
  }, []);

  return (
    <SeancesContext.Provider value={{ seances, setSeances, loading, error, refetch, ajouterSeance, modifierSeance, supprimerSeance }}>
      {children}
    </SeancesContext.Provider>
  );
};

export const useSeances = () => {
  const context = useContext(SeancesContext);
  if (context === undefined) {
    throw new Error("useSeances must be used within a SeancesProvider");
  }
  return context;
};
