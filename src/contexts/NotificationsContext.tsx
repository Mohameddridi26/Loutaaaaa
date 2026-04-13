import { createContext, useContext, useMemo, useState, useCallback, ReactNode } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useReports } from "@/contexts/ReportsContext";
import { useInscriptions } from "@/contexts/InscriptionsContext";
import { useSeances } from "@/contexts/SeancesContext";

const STORAGE_KEY = "fitzone_notifications_seen";

function getSeenCounts(): Record<string, number> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function setSeenCount(id: string, count: number) {
  const prev = getSeenCounts();
  prev[id] = count;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(prev));
}

export interface NotificationItem {
  id: string;
  type: "signalement" | "demande_inscription" | "seance";
  label: string;
  count: number;
  rawCount: number;
  href?: string;
}

interface NotificationsContextType {
  notifications: NotificationItem[];
  totalCount: number;
  markAsConsulted: (id: string, currentCount: number) => void;
}

const NotificationsContext = createContext<NotificationsContextType | undefined>(undefined);

export const NotificationsProvider = ({ children }: { children: ReactNode }) => {
  const { user } = useAuth();
  const { reports, getReportsAuteur, getReportsEnAttente } = useReports();
  const { inscriptions } = useInscriptions();
  const { seances } = useSeances();
  const [consultedVersion, setConsultedVersion] = useState(0);

  const markAsConsulted = useCallback((id: string, currentCount: number) => {
    setSeenCount(id, currentCount);
    setConsultedVersion((v) => v + 1);
  }, []);

  const value = useMemo(() => {
    if (!user) return { notifications: [], totalCount: 0, markAsConsulted };

    const seen = getSeenCounts();
    const notifications: NotificationItem[] = [];

    if (user.role === "admin") {
      const reportsEnAttente = getReportsEnAttente().length;
      const displayReports = Math.max(0, reportsEnAttente - (seen["signalements"] ?? 0));
      if (displayReports > 0) {
        notifications.push({
          id: "signalements",
          type: "signalement",
          label: "Signalement(s) en attente de réponse",
          count: displayReports,
          rawCount: reportsEnAttente,
          href: "/admin#signalements",
        });
      }
      const demandesEnAttente = inscriptions.filter(
        (i) => i.statut !== "valide" && i.statut !== "rejete"
      ).length;
      const displayDemandes = Math.max(0, demandesEnAttente - (seen["demandes"] ?? 0));
      if (displayDemandes > 0) {
        notifications.push({
          id: "demandes",
          type: "demande_inscription",
          label: "Demande(s) d'inscription / abonnement en attente",
          count: displayDemandes,
          rawCount: demandesEnAttente,
          href: "/admin#validations",
        });
      }
      const seancesProchaines = seances.filter((s) => {
        const d = new Date(s.date + "T" + s.heureDebut);
        return d >= new Date();
      }).length;
      const displaySeancesAdmin = Math.max(0, seancesProchaines - (seen["seances_admin"] ?? 0));
      if (displaySeancesAdmin > 0) {
        notifications.push({
          id: "seances_admin",
          type: "seance",
          label: "Séance(s) planifiée(s) à venir",
          count: displaySeancesAdmin,
          rawCount: seancesProchaines,
          href: "/admin",
        });
      }
    }

    if (user.role === "membre") {
      const mesReports = getReportsAuteur(user.id);
      const avecReponse = mesReports.filter((r) => r.reponseAdmin);
      const displayReponses = Math.max(0, avecReponse.length - (seen["reponses-signalements"] ?? 0));
      if (displayReponses > 0) {
        notifications.push({
          id: "reponses-signalements",
          type: "signalement",
          label: "Réponse(s) de l'admin à vos signalements",
          count: displayReponses,
          rawCount: avecReponse.length,
          href: "/espace-membre/signalements",
        });
      }
      const seancesProchaines = seances.filter((s) => {
        const d = new Date(s.date + "T" + s.heureDebut);
        return d >= new Date();
      }).length;
      const displaySeances = Math.max(0, seancesProchaines - (seen["seances_membre"] ?? 0));
      if (displaySeances > 0) {
        notifications.push({
          id: "seances_membre",
          type: "seance",
          label: "Séance(s) disponible(s)",
          count: displaySeances,
          rawCount: seancesProchaines,
          href: "/espace-membre/reservations",
        });
      }
    }

    if (user.role === "coach") {
      const mesReports = getReportsAuteur(user.id);
      const avecReponse = mesReports.filter((r) => r.reponseAdmin);
      const displayReponses = Math.max(0, avecReponse.length - (seen["reponses-signalements"] ?? 0));
      if (displayReponses > 0) {
        notifications.push({
          id: "reponses-signalements",
          type: "signalement",
          label: "Réponse(s) de l'admin à vos signalements",
          count: displayReponses,
          rawCount: avecReponse.length,
          href: "/espace-coach/signalements",
        });
      }
      const nomComplet = `${user.prenom} ${user.nom}`.trim();
      const mesSeances = seances.filter((s) => s.coach?.trim() === nomComplet);
      const seancesProchaines = mesSeances.filter((s) => {
        const d = new Date(s.date + "T" + s.heureDebut);
        return d >= new Date();
      }).length;
      const displaySeancesCoach = Math.max(0, seancesProchaines - (seen["seances_coach"] ?? 0));
      if (displaySeancesCoach > 0) {
        notifications.push({
          id: "seances_coach",
          type: "seance",
          label: "Séance(s) à animer",
          count: displaySeancesCoach,
          rawCount: seancesProchaines,
          href: "/espace-coach/seances",
        });
      }
    }

    const totalCount = notifications.reduce((acc, n) => acc + n.count, 0);

    return { notifications, totalCount, markAsConsulted };
  }, [user, reports, inscriptions, seances, getReportsAuteur, getReportsEnAttente, consultedVersion, markAsConsulted]);

  return (
    <NotificationsContext.Provider value={value}>
      {children}
    </NotificationsContext.Provider>
  );
};

export const useNotifications = () => {
  const context = useContext(NotificationsContext);
  if (context === undefined) {
    throw new Error("useNotifications must be used within a NotificationsProvider");
  }
  return context;
};
