import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from "react";
import type { Report, StatutReport, TypeReport } from "@/lib/reports";
import { api } from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";

interface ReportsContextType {
  reports: Report[];
  setReports: React.Dispatch<React.SetStateAction<Report[]>>;
  loading: boolean;
  error: string | null;
  refetch: (params?: { statut?: string }) => Promise<void>;
  ajouterReport: (report: Omit<Report, "id" | "dateCreation" | "statut">) => Promise<{ success: boolean; message?: string }>;
  repondreReport: (id: string, payload: { reponse_admin: string; statut: StatutReport }) => Promise<{ success: boolean; message?: string }>;
  supprimerReportApi: (id: string) => Promise<{ success: boolean; message?: string }>;
  modifierReport: (id: string, report: Partial<Report>) => void;
  supprimerReport: (id: string) => void;
  getReportsAuteur: (auteurId: string) => Report[];
  getReportsEnAttente: () => Report[];
}

const ReportsContext = createContext<ReportsContextType | undefined>(undefined);

function mapApiToReport(r: Record<string, unknown>): Report {
  const dateCreation = r.date_creation;
  const dateReponse = r.date_reponse;
  return {
    id: String(r.id ?? ""),
    auteurId: String(r.auteur_id ?? ""),
    auteurNom: String(r.auteur_nom ?? ""),
    auteurEmail: String(r.auteur_email ?? ""),
    auteurRole: (r.auteur_role === "coach" ? "coach" : "membre") as "membre" | "coach",
    type: (r.type as TypeReport) ?? "autre",
    titre: String(r.titre ?? ""),
    description: String(r.description ?? ""),
    dateCreation: typeof dateCreation === "string" ? dateCreation.slice(0, 10) : "",
    statut: (r.statut as StatutReport) ?? "en_attente",
    reponseAdmin: r.reponse_admin as string | undefined,
    dateReponse: typeof dateReponse === "string" ? dateReponse.slice(0, 10) : undefined,
  };
}

export const ReportsProvider = ({ children }: { children: ReactNode }) => {
  const { user } = useAuth();
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async (params?: { statut?: string }) => {
    if (!user?.id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const searchParams = new URLSearchParams();
      if (params?.statut) searchParams.set("statut", params.statut);
      const qs = searchParams.toString();
      const url = qs ? `/api/reports?${qs}` : "/api/reports";
      const data = await api.get<{ reports: unknown[] }>(url);
      if (data.success && Array.isArray(data.reports)) {
        setReports(data.reports.map((r: Record<string, unknown>) => mapApiToReport(r)));
      }
    } catch (err) {
      setReports([]);
      setError(err instanceof Error ? err.message : "Erreur chargement signalements");
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  const ajouterReport = useCallback(async (reportData: Omit<Report, "id" | "dateCreation" | "statut">): Promise<{ success: boolean; message?: string }> => {
    try {
      const res = await api.post<{ success: boolean; message?: string }>("/api/reports", {
        type: reportData.type,
        titre: reportData.titre,
        description: reportData.description,
      });
      if (res.success) {
        await refetch();
        return { success: true };
      }
      return { success: false, message: res.message ?? "Erreur" };
    } catch (err: unknown) {
      const e = err as { data?: { message?: string }; message?: string };
      return { success: false, message: e?.data?.message ?? e?.message ?? "Impossible d'envoyer le signalement." };
    }
  }, [refetch]);

  const repondreReport = useCallback(async (id: string, payload: { reponse_admin: string; statut: StatutReport }): Promise<{ success: boolean; message?: string }> => {
    try {
      const res = await api.put<{ success: boolean; message?: string }>(`/api/reports/${id}/respond`, payload);
      if (res.success) {
        await refetch();
        return { success: true };
      }
      return { success: false, message: res.message ?? "Erreur" };
    } catch (err: unknown) {
      const e = err as { data?: { message?: string }; message?: string };
      return { success: false, message: e?.data?.message ?? e?.message ?? "Impossible d'envoyer la réponse." };
    }
  }, [refetch]);

  const supprimerReportApi = useCallback(async (id: string): Promise<{ success: boolean; message?: string }> => {
    try {
      const res = await api.delete<{ success: boolean; message?: string }>(`/api/reports/${id}`);
      if (res.success) {
        await refetch();
        return { success: true };
      }
      return { success: false, message: res.message ?? "Erreur" };
    } catch (err: unknown) {
      const e = err as { data?: { message?: string }; message?: string };
      return { success: false, message: e?.data?.message ?? e?.message ?? "Impossible de supprimer le signalement." };
    }
  }, [refetch]);

  const modifierReport = useCallback((id: string, report: Partial<Report>) => {
    setReports((prev) => prev.map((r) => (r.id === id ? { ...r, ...report } : r)));
  }, []);

  const supprimerReport = useCallback((id: string) => {
    setReports((prev) => prev.filter((r) => r.id !== id));
  }, []);

  const getReportsAuteur = useCallback(
    (auteurId: string) => reports.filter((r) => r.auteurId === auteurId),
    [reports]
  );

  const getReportsEnAttente = useCallback(
    () => reports.filter((r) => r.statut === "en_attente"),
    [reports]
  );

  return (
    <ReportsContext.Provider
      value={{
        reports,
        setReports,
        loading,
        error,
        refetch,
        ajouterReport,
        repondreReport,
        supprimerReportApi,
        modifierReport,
        supprimerReport,
        getReportsAuteur,
        getReportsEnAttente,
      }}
    >
      {children}
    </ReportsContext.Provider>
  );
};

export const useReports = () => {
  const context = useContext(ReportsContext);
  if (context === undefined) {
    throw new Error("useReports must be used within a ReportsProvider");
  }
  return context;
};
