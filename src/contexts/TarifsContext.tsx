import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from "react";
import type { PlanTarif } from "@/lib/tarifs";
import { api } from "@/lib/api";

interface TarifsContextType {
  plans: PlanTarif[];
  setPlans: React.Dispatch<React.SetStateAction<PlanTarif[]>>;
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
  ajouterPlan: (plan: PlanTarif) => Promise<void>;
  modifierPlan: (id: string, plan: Partial<PlanTarif>) => Promise<void>;
  supprimerPlan: (id: string) => Promise<void>;
}

const TarifsContext = createContext<TarifsContextType | undefined>(undefined);

function mapApiTarifToPlan(t: { id: string; name: string; price: number | string; period: string; description: string | null; popular: boolean; actif: boolean; features?: string[] }): PlanTarif {
  return {
    id: t.id,
    name: t.name,
    price: typeof t.price === "number" ? String(t.price) : String(t.price ?? ""),
    period: t.period ?? "",
    description: t.description ?? "",
    features: Array.isArray(t.features) ? t.features : [],
    popular: Boolean(t.popular),
    actif: t.actif != null ? Boolean(t.actif) : true,
  };
}

export const TarifsProvider = ({ children }: { children: ReactNode }) => {
  const [plans, setPlans] = useState<PlanTarif[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.get<{ tarifs: unknown[] }>("/api/tarifs");
      if (data.success && Array.isArray(data.tarifs)) {
        setPlans(data.tarifs.map((t: Record<string, unknown>) => mapApiTarifToPlan(t as Parameters<typeof mapApiTarifToPlan>[0])));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur chargement tarifs");
      setPlans([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refetch();
  }, [refetch]);

  const ajouterPlan = useCallback(
    async (plan: PlanTarif) => {
      try {
        const priceNum = typeof plan.price === "string" ? parseFloat(plan.price.replace(/\s/g, "")) : plan.price;
        await api.post("/api/tarifs", {
          name: plan.name,
          price: priceNum,
          period: plan.period,
          description: plan.description || null,
          popular: plan.popular,
          features: plan.features ?? [],
        });
        await refetch();
      } catch (err) {
        throw err;
      }
    },
    [refetch]
  );

  const modifierPlan = useCallback(
    async (id: string, plan: Partial<PlanTarif>) => {
      try {
        const priceNum =
          plan.price != null
            ? typeof plan.price === "string"
              ? parseFloat(String(plan.price).replace(/\s/g, ""))
              : plan.price
            : undefined;
        await api.put(`/api/tarifs/${id}`, {
          name: plan.name,
          price: priceNum,
          period: plan.period,
          description: plan.description,
          popular: plan.popular,
          actif: plan.actif,
          features: plan.features,
        });
        await refetch();
      } catch (err) {
        throw err;
      }
    },
    [refetch]
  );

  const supprimerPlan = useCallback(
    async (id: string) => {
      try {
        await api.delete(`/api/tarifs/${id}`);
        await refetch();
      } catch (err) {
        throw err;
      }
    },
    [refetch]
  );

  return (
    <TarifsContext.Provider value={{ plans, setPlans, loading, error, refetch, ajouterPlan, modifierPlan, supprimerPlan }}>
      {children}
    </TarifsContext.Provider>
  );
};

export const useTarifs = () => {
  const context = useContext(TarifsContext);
  if (context === undefined) {
    throw new Error("useTarifs must be used within a TarifsProvider");
  }
  return context;
};
