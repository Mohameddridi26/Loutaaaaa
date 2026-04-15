import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from "react";
import type { Abonnement, StatutAbonnement, TypeAbonnement } from "@/lib/abonnements";
import { api } from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";

interface AbonnementsContextType {
  abonnements: Abonnement[];
  setAbonnements: React.Dispatch<React.SetStateAction<Abonnement[]>>;
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
  ajouterAbonnement: (abonnement: Abonnement) => Promise<void>;
  modifierAbonnement: (id: string, abonnement: Partial<Abonnement>) => Promise<void>;
  supprimerAbonnement: (id: string) => Promise<void>;
  getAbonnementMembre: (membreId: string) => Abonnement | undefined;
  renouvelerAbonnement: (abonnementId: string, nouveauType: TypeAbonnement, nouveauPrix: number) => Promise<void>;
  /** Mettre en gel (Trimestriel / Annuel uniquement) */
  mettreEnGel: (abonnementId: string, dateDebutGel: string, dateFinGel: string) => Promise<void>;
  /** Terminer le gel */
  terminerGel: (abonnementId: string) => Promise<void>;
}

const AbonnementsContext = createContext<AbonnementsContextType | undefined>(undefined);

const tarifIdToType: Record<string, TypeAbonnement> = {
  mensuel: "Mensuel",
  trimestriel: "Trimestriel",
  annuel: "Annuel",
};

const typeToTarifId: Record<TypeAbonnement, string> = {
  Mensuel: "mensuel",
  Trimestriel: "trimestriel",
  Annuel: "annuel",
};

function mapApiToAbonnement(a: Record<string, unknown>): Abonnement {
  const dateDebut = a.date_debut;
  const dateFin = a.date_fin;
  const tarifId = String(a.tarif_id ?? "");
  const type = tarifIdToType[tarifId.toLowerCase()] ?? "Mensuel";
  const prix = Number(a.tarif_price ?? a.prix ?? 0) || (type === "Mensuel" ? 160 : type === "Trimestriel" ? 420 : 1460);
  const gelDebut = a.gel_debut;
  const gelFin = a.gel_fin;
  return {
    id: String(a.id ?? ""),
    membreId: String(a.user_id ?? ""),
    membreNom: String(a.membre_nom ?? ""),
    membreEmail: String(a.membre_email ?? ""),
    membreTel: String(a.membre_tel ?? ""),
    membreSexe:
      a.membre_sexe === "homme" || a.membre_sexe === "femme"
        ? (a.membre_sexe as "homme" | "femme")
        : null,
    membreProfilePhotoPath: a.membre_profile_photo_path != null ? String(a.membre_profile_photo_path) : null,
    type,
    prix,
    dateDebut: typeof dateDebut === "string" ? dateDebut.slice(0, 10) : "",
    dateFin: typeof dateFin === "string" ? dateFin.slice(0, 10) : "",
    statut: (a.statut as StatutAbonnement) ?? "actif",
    renouvellementAuto: false,
    gelDebut: gelDebut != null ? String(gelDebut).slice(0, 10) : null,
    gelFin: gelFin != null ? String(gelFin).slice(0, 10) : null,
    methodePaiement: a.methode_paiement != null ? String(a.methode_paiement) : null,
  };
}

export const AbonnementsProvider = ({ children }: { children: ReactNode }) => {
  const { user } = useAuth();
  const [abonnements, setAbonnements] = useState<Abonnement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    if (user?.role !== "admin") {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await api.get<{ abonnements: unknown[] }>("/api/abonnements");
      if (data.success && Array.isArray(data.abonnements)) {
        setAbonnements(data.abonnements.map((a: Record<string, unknown>) => mapApiToAbonnement(a)));
      }
    } catch (err) {
      setAbonnements([]);
      setError(err instanceof Error ? err.message : "Erreur chargement abonnements");
    } finally {
      setLoading(false);
    }
  }, [user?.role]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  const ajouterAbonnement = useCallback(
    async (abonnement: Abonnement) => {
      try {
        const tarif_id = typeToTarifId[abonnement.type] ?? "mensuel";
        await api.post("/api/abonnements", {
          user_id: abonnement.membreId,
          tarif_id,
          type: abonnement.type,
          prix: abonnement.prix,
          date_debut: abonnement.dateDebut,
        });
        await refetch();
      } catch (err) {
        throw err;
      }
    },
    [refetch]
  );

  const modifierAbonnement = useCallback(
    async (id: string, abonnement: Partial<Abonnement>) => {
      try {
        if (abonnement.statut != null) {
          await api.put(`/api/abonnements/${id}`, { statut: abonnement.statut });
        }
        await refetch();
      } catch (err) {
        throw err;
      }
    },
    [refetch]
  );

  const supprimerAbonnement = useCallback(
    async (id: string) => {
      await api.delete(`/api/abonnements/${id}`);
      await refetch();
    },
    [refetch]
  );

  const getAbonnementMembre = useCallback(
    (membreId: string) => {
      return abonnements.find((a) => a.membreId === membreId && a.statut === "actif");
    },
    [abonnements]
  );

  const renouvelerAbonnement = useCallback(
    async (abonnementId: string, nouveauType: TypeAbonnement, nouveauPrix: number) => {
      try {
        await api.put(`/api/abonnements/${abonnementId}/renew`, {
          nouveau_type: nouveauType,
          nouveau_prix: nouveauPrix,
        });
        await refetch();
      } catch (err) {
        throw err;
      }
    },
    [refetch]
  );

  const mettreEnGel = useCallback(
    async (abonnementId: string, dateDebutGel: string, dateFinGel: string) => {
      await api.put(`/api/abonnements/${abonnementId}/gel`, {
        date_debut_gel: dateDebutGel,
        date_fin_gel: dateFinGel,
      });
      await refetch();
    },
    [refetch]
  );

  const terminerGel = useCallback(
    async (abonnementId: string) => {
      await api.put(`/api/abonnements/${abonnementId}/gel/reprendre`);
      await refetch();
    },
    [refetch]
  );

  return (
    <AbonnementsContext.Provider
      value={{
        abonnements,
        setAbonnements,
        loading,
        error,
        refetch,
        ajouterAbonnement,
        modifierAbonnement,
        supprimerAbonnement,
        getAbonnementMembre,
        renouvelerAbonnement,
        mettreEnGel,
        terminerGel,
      }}
    >
      {children}
    </AbonnementsContext.Provider>
  );
};

export const useAbonnements = () => {
  const context = useContext(AbonnementsContext);
  if (context === undefined) {
    throw new Error("useAbonnements must be used within an AbonnementsProvider");
  }
  return context;
};
