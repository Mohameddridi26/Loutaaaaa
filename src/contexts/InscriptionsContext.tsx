import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from "react";
import type { Inscription, StatutInscription } from "@/lib/inscriptions";
import { api } from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";

interface InscriptionsContextType {
  inscriptions: Inscription[];
  setInscriptions: React.Dispatch<React.SetStateAction<Inscription[]>>;
  /** Inscription validée du membre connecté (avec chemins documents) */
  myDocumentsInscription: Inscription | null;
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
  refetchDocumentsMembre: () => Promise<void>;
  ajouterInscription: (inscription: Inscription) => void;
  modifierInscription: (id: string, inscription: Partial<Inscription>) => void;
  supprimerInscription: (id: string) => void;
}

const InscriptionsContext = createContext<InscriptionsContextType | undefined>(undefined);

function mapApiToInscription(i: Record<string, unknown>): Inscription {
  const dateSoumission = i.date_soumission;
  return {
    id: String(i.id ?? ""),
    nom: String(i.nom ?? ""),
    prenom: String(i.prenom ?? ""),
    email: String(i.email ?? ""),
    telephone: String(i.telephone ?? ""),
    cin: String(i.cin ?? ""),
    dateSoumission: typeof dateSoumission === "string" ? dateSoumission.slice(0, 10) : "",
    statut: (i.statut as StatutInscription) ?? "en_attente_validation",
    certificatMedical: Boolean(i.certificat_medical),
    assurance: Boolean(i.assurance),
    photo: Boolean(i.photo),
    photoPath: i.photo_path != null ? String(i.photo_path) : null,
    userProfilePhotoPath: i.user_profile_photo_path != null ? String(i.user_profile_photo_path) : null,
    certificatMedicalPath: i.certificat_medical_path != null ? String(i.certificat_medical_path) : null,
    assurancePath: i.assurance_path != null ? String(i.assurance_path) : null,
    piecesManquantes: Array.isArray(i.piecesManquantes) ? (i.piecesManquantes as string[]) : [],
    typeAbonnementDemande: i.type_abonnement_demande as Inscription["typeAbonnementDemande"],
    methodePaiement: i.methode_paiement as Inscription["methodePaiement"],
  };
}

export const InscriptionsProvider = ({ children }: { children: ReactNode }) => {
  const { user } = useAuth();
  const [inscriptions, setInscriptions] = useState<Inscription[]>([]);
  const [myDocumentsInscription, setMyDocumentsInscription] = useState<Inscription | null>(null);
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
      const data = await api.get<{ inscriptions: unknown[] }>("/api/inscriptions");
      if (data.success && Array.isArray(data.inscriptions)) {
        setInscriptions(data.inscriptions.map((i: Record<string, unknown>) => mapApiToInscription(i)));
      }
    } catch (err) {
      setInscriptions([]);
      setError(err instanceof Error ? err.message : "Erreur chargement inscriptions");
    } finally {
      setLoading(false);
    }
  }, [user?.role]);

  const refetchDocumentsMembre = useCallback(async () => {
    if (user?.role !== "membre") return;
    try {
      const data = await api.get<{ success: boolean; inscription: Record<string, unknown> | null }>("/api/inscriptions/my-documents");
      if (data.success && data.inscription) {
        setMyDocumentsInscription(mapApiToInscription(data.inscription));
      } else {
        setMyDocumentsInscription(null);
      }
    } catch {
      setMyDocumentsInscription(null);
    }
  }, [user?.role]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  useEffect(() => {
    if (user?.role === "membre") refetchDocumentsMembre();
    else setMyDocumentsInscription(null);
  }, [user?.role, refetchDocumentsMembre]);

  const ajouterInscription = useCallback((inscription: Inscription) => {
    setInscriptions((prev) => [...prev, inscription]);
  }, []);

  const modifierInscription = useCallback((id: string, inscription: Partial<Inscription>) => {
    setInscriptions((prev) => prev.map((i) => (i.id === id ? { ...i, ...inscription } : i)));
  }, []);

  const supprimerInscription = useCallback((id: string) => {
    setInscriptions((prev) => prev.filter((i) => i.id !== id));
  }, []);

  return (
    <InscriptionsContext.Provider value={{ inscriptions, setInscriptions, myDocumentsInscription, loading, error, refetch, refetchDocumentsMembre, ajouterInscription, modifierInscription, supprimerInscription }}>
      {children}
    </InscriptionsContext.Provider>
  );
};

export const useInscriptions = () => {
  const context = useContext(InscriptionsContext);
  if (context === undefined) {
    throw new Error("useInscriptions must be used within an InscriptionsProvider");
  }
  return context;
};
