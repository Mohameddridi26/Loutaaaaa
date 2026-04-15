import { useState, useEffect, useCallback } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  FileCheck,
  Calendar,
  AlertTriangle,
  Check,
  X,
  FileWarning,
  Shield,
  CreditCard,
  Banknote,
  Building2,
  Landmark,
  Plus,
  Edit,
  Trash2,
  Clock,
  MapPin,
  User,
  MessageSquare,
  CheckCircle,
  BarChart3,
} from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import CalendarPreview from "@/components/CalendarPreview";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { type Inscription, type StatutInscription } from "@/lib/inscriptions";
import {
  type Seance,
  sallesDisponibles,
  validerSeance,
  type ConflitCoach,
} from "@/lib/seances";
import { api, getDocumentUrl } from "@/lib/api";
import { useSeances } from "@/contexts/SeancesContext";
import { useReservations } from "@/contexts/ReservationsContext";
import { useInscriptions } from "@/contexts/InscriptionsContext";
import { useReports } from "@/contexts/ReportsContext";
import { useNotifications } from "@/contexts/NotificationsContext";
import { useAbonnements } from "@/contexts/AbonnementsContext";
import { coursData, type SportId } from "@/lib/cours";
import { domainesSpecialite, type Disponibilite } from "@/lib/coach";
import { useTarifs } from "@/contexts/TarifsContext";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { typesReportConfig, statutReportConfig, type StatutReport } from "@/lib/reports";
import { Textarea } from "@/components/ui/textarea";
import AdminDashboard from "@/components/admin/AdminDashboard";

const statutConfig: Record<StatutInscription, { label: string; className: string }> = {
  en_attente_validation: {
    label: "En attente de validation",
    className: "bg-amber-500/20 text-amber-500 border-amber-500/30",
  },
  en_attente_pieces: {
    label: "En attente de pièces",
    className: "bg-orange-500/20 text-orange-500 border-orange-500/30",
  },
  valide: { label: "Validé", className: "bg-green-500/20 text-green-500 border-green-500/30" },
  rejete: { label: "Rejeté", className: "bg-red-500/20 text-red-500 border-red-500/30" },
};

interface Coach {
  id: string;
  user_id?: string; // pour DELETE /api/users/:id
  nom: string;
  prenom: string;
  email: string;
  mdp: string;
  specialites: string[]; // 1 à 2 spécialités maximum
  tel: string;
  profile_photo_path?: string | null;
  disponibilites?: Disponibilite[]; // Disponibilités du coach
}

interface SiteSettingsForm {
  nom: string;
  aboutText: string;
  adresse: string;
  ville: string;
  telephone: string;
  email: string;
  horaires: string;
  googleMapsLink: string;
  googleMapsEmbedUrl: string;
}

const DEFAULT_SITE_SETTINGS: SiteSettingsForm = {
  nom: "Fit Zone",
  aboutText:
    "Fit Zone est une salle de sport moderne pensée pour tous les niveaux. Notre mission est de vous offrir un encadrement sérieux, des équipements performants et une ambiance motivante pour transformer vos objectifs en résultats durables.",
  adresse: "3 Rue Salah Ayach",
  ville: "Le Kef, Tunisie",
  telephone: "+216 96094360",
  email: "dridiii.mohamedd@gmail.com",
  horaires: "Lun–Ven 6h–22h, Sam–Dim 8h–20h",
  googleMapsLink: "https://www.google.com/maps/search/?api=1&query=3+Rue+Salah+Ayach,+Le+Kef,+Tunisie",
  googleMapsEmbedUrl: "https://www.google.com/maps?q=3+Rue+Salah+Ayach,+Le+Kef,+Tunisie&output=embed",
};

// Mapping entre les activités et les spécialités
const mappingActiviteSpecialite: Record<SportId, string> = {
  musculation: "Musculation",
  crossfit: "CrossFit",
  yoga: "Yoga",
  zumba: "Zumba",
  boxe: "Boxe",
  pilates: "Pilates",
};

const AdminPage = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user } = useAuth();
  const { inscriptions, setInscriptions, refetch: refetchInscriptions } = useInscriptions();
  const { reservations, refetch: refetchReservations } = useReservations();
  const { reports, repondreReport, supprimerReportApi, modifierReport, getReportsEnAttente } = useReports();
  const { markAsConsulted } = useNotifications();
  const { abonnements, ajouterAbonnement, refetch: refetchAbonnements } = useAbonnements();
  const { plans } = useTarifs();
  const [reportEnCours, setReportEnCours] = useState<string | null>(null);
  const [reponseReport, setReponseReport] = useState("");
  const [statutReport, setStatutReport] = useState<StatutReport>("en_attente");
  const { seances, setSeances, refetch: refetchSeances } = useSeances();
  const [seanceDialogOpen, setSeanceDialogOpen] = useState(false);
  const [seanceEnEdition, setSeanceEnEdition] = useState<Seance | null>(null);
  const [nouvelleSeance, setNouvelleSeance] = useState<Omit<Seance, "id">>({
    activite: "musculation",
    coach: "",
    salle: "",
    date: format(new Date(), "yyyy-MM-dd"),
    heureDebut: "09:00",
    heureFin: "10:00",
    capaciteMax: 20,
    inscrits: 0,
  });
  const [conflitDetecte, setConflitDetecte] = useState<ConflitCoach | null>(null);
  const [coachs, setCoachs] = useState<Coach[]>([]);
  const [coachsLoading, setCoachsLoading] = useState(true);
  const [adminTab, setAdminTab] = useState(() => {
    const hash = window.location.hash.slice(1);
    if (hash === "dashboard" || hash === "validations" || hash === "coachs" || hash === "planning" || hash === "signalements" || hash === "modification") {
      return hash;
    }
    return "validations";
  });
  const [documentsInscriptionDialog, setDocumentsInscriptionDialog] = useState<Inscription | null>(null);
  const [siteSettings, setSiteSettings] = useState<SiteSettingsForm>(DEFAULT_SITE_SETTINGS);
  const [siteSettingsLoading, setSiteSettingsLoading] = useState(false);
  const [siteSettingsSaving, setSiteSettingsSaving] = useState(false);

  // Synchroniser l'onglet avec le hash
  useEffect(() => {
    const hash = location.hash.slice(1);
    if (
      hash === "dashboard" ||
      hash === "validations" ||
      hash === "coachs" ||
      hash === "planning" ||
      hash === "signalements" ||
      hash === "modification"
    ) {
      setAdminTab(hash);
      if (hash === "validations") {
        const n = inscriptions.filter(
          (i) => i.statut !== "valide" && i.statut !== "rejete"
        ).length;
        if (n > 0) markAsConsulted("demandes", n);
      } else if (hash === "planning") {
        const n = seances.filter(
          (s) => new Date(s.date + "T" + s.heureDebut) >= new Date()
        ).length;
        if (n > 0) markAsConsulted("seances_admin", n);
      } else if (hash === "signalements") {
        const n = getReportsEnAttente().length;
        if (n > 0) markAsConsulted("signalements", n);
      }
    }
  }, [location.hash, inscriptions, seances, getReportsEnAttente, markAsConsulted]);

  // Charger les coaches depuis l'API
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setCoachsLoading(true);
      try {
        const data = await api.get<{ coaches: unknown[] }>("/api/coaches");
        if (cancelled) return;
        if (data.success && Array.isArray(data.coaches)) {
          const list: Coach[] = (data.coaches as Record<string, unknown>[]).map((c) => ({
            id: String(c.id ?? ""),
            user_id: c.user_id != null ? String(c.user_id) : undefined,
            nom: String(c.nom ?? ""),
            prenom: String(c.prenom ?? ""),
            email: String(c.email ?? ""),
            mdp: "",
            specialites: Array.isArray(c.specialites) ? (c.specialites as string[]) : [],
            tel: String(c.tel ?? ""),
            profile_photo_path: c.profile_photo_path != null ? String(c.profile_photo_path) : null,
            disponibilites: [],
          }));
          setCoachs(list);
        }
      } catch {
        if (!cancelled) setCoachs([]);
      } finally {
        if (!cancelled) setCoachsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const refetchSiteSettings = useCallback(async () => {
    setSiteSettingsLoading(true);
    try {
      const res = await api.get<{ success: boolean; settings?: Partial<SiteSettingsForm> }>("/api/site-settings/public");
      if (res.success && res.settings) {
        setSiteSettings((prev) => ({ ...prev, ...res.settings }));
      }
    } catch {
      setSiteSettings(DEFAULT_SITE_SETTINGS);
    } finally {
      setSiteSettingsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refetchSiteSettings();
  }, [refetchSiteSettings]);

  const refetchCoachs = useCallback(async () => {
    try {
      const data = await api.get<{ coaches: unknown[] }>("/api/coaches");
      if (data.success && Array.isArray(data.coaches)) {
        const list: Coach[] = (data.coaches as Record<string, unknown>[]).map((c) => ({
          id: String(c.id ?? ""),
          user_id: c.user_id != null ? String(c.user_id) : undefined,
          nom: String(c.nom ?? ""),
          prenom: String(c.prenom ?? ""),
          email: String(c.email ?? ""),
          mdp: "",
          specialites: Array.isArray(c.specialites) ? (c.specialites as string[]) : [],
          tel: String(c.tel ?? ""),
          profile_photo_path: c.profile_photo_path != null ? String(c.profile_photo_path) : null,
          disponibilites: [],
        }));
        setCoachs(list);
      }
    } catch {
      setCoachs([]);
    }
  }, []);

  const [coachDialogOpen, setCoachDialogOpen] = useState(false);
  const [coachEnEdition, setCoachEnEdition] = useState<Coach | null>(null);
  const [coachConsultationDialog, setCoachConsultationDialog] = useState<Coach | null>(null);
  const [nouveauCoach, setNouveauCoach] = useState<Omit<Coach, "id">>({
    nom: "",
    prenom: "",
    email: "",
    mdp: "",
    specialites: [],
    tel: "",
  });

  const [demandesEnAttenteCount, setDemandesEnAttenteCount] = useState(0);
  useEffect(() => {
    api.get<{ demandes?: unknown[] }>("/api/demandes-inscription").then((data) => {
      if (data.success && Array.isArray(data.demandes)) setDemandesEnAttenteCount(data.demandes.length);
    }).catch(() => {});
  }, []);

  const inscriptionsEnBase = inscriptions.filter((i) => i.id.startsWith("ins-"));
  const aValider = inscriptionsEnBase.filter((i) => i.statut === "en_attente_validation").length;
  const aPieces = inscriptionsEnBase.filter((i) => i.statut === "en_attente_pieces").length;
  const abonnementsExpirant = abonnements.filter((a) => a.statut === "a_renouveler").length;

  const getNomCompletCoach = (coach: Coach) => `${coach.prenom} ${coach.nom}`.trim();

  const getActivitesPourCoach = (coachNom: string): SportId[] => {
    const allActivites = Object.keys(coursData) as SportId[];
    const coach = coachs.find((c) => getNomCompletCoach(c) === coachNom);
    if (!coach || !Array.isArray(coach.specialites) || coach.specialites.length === 0) {
      return allActivites;
    }

    const specialitesCoach = coach.specialites
      .map((s) => String(s).trim().toLowerCase())
      .filter(Boolean);

    const activitesFiltrees = allActivites.filter((activite) => {
      const specialiteRequise = mappingActiviteSpecialite[activite];
      return specialitesCoach.includes(String(specialiteRequise).toLowerCase());
    });

    return activitesFiltrees.length > 0 ? activitesFiltrees : allActivites;
  };

  const activitesDisponiblesPourCoach = nouvelleSeance.coach
    ? getActivitesPourCoach(nouvelleSeance.coach)
    : (Object.keys(coursData) as SportId[]);

  const activitesAffichees = activitesDisponiblesPourCoach.includes(nouvelleSeance.activite)
    ? activitesDisponiblesPourCoach
    : [nouvelleSeance.activite, ...activitesDisponiblesPourCoach];

  const ouvrirDialogCoach = (coach?: Coach) => {
    if (coach) {
      setCoachEnEdition(coach);
      setNouveauCoach({
        nom: coach.nom,
        prenom: coach.prenom,
        email: coach.email,
        mdp: "",
        specialites: [...coach.specialites],
        tel: coach.tel,
      });
    } else {
      setCoachEnEdition(null);
      setNouveauCoach({
        nom: "",
        prenom: "",
        email: "",
        mdp: "",
        specialites: [],
        tel: "",
      });
    }
    setCoachDialogOpen(true);
  };

  const fermerDialogCoach = () => {
    setCoachDialogOpen(false);
    setCoachEnEdition(null);
    setNouveauCoach({
      nom: "",
      prenom: "",
      email: "",
      mdp: "",
      specialites: [],
      tel: "",
    });
  };

  const handleSauvegarderCoach = async () => {
    if (!nouveauCoach.nom.trim() || !nouveauCoach.prenom.trim() || !nouveauCoach.email.trim() || nouveauCoach.specialites.length === 0) {
      toast({
        variant: "destructive",
        title: "Champs requis manquants",
        description: "Veuillez remplir tous les champs obligatoires, y compris au moins une spécialité.",
      });
      return;
    }
    
    if (nouveauCoach.specialites.length > 2) {
      toast({
        variant: "destructive",
        title: "Trop de spécialités",
        description: "Un coach ne peut avoir qu'un maximum de 2 spécialités.",
      });
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(nouveauCoach.email)) {
      toast({
        variant: "destructive",
        title: "Email invalide",
        description: "Veuillez entrer une adresse email valide.",
      });
      return;
    }

    // Vérifier si l'email existe déjà (sauf pour le coach en édition)
    const emailExiste = coachs.some(
      (c) => c.email === nouveauCoach.email && c.id !== coachEnEdition?.id
    );
    if (emailExiste) {
      toast({
        variant: "destructive",
        title: "Email déjà utilisé",
        description: "Un coach avec cet email existe déjà.",
      });
      return;
    }

    if (coachEnEdition) {
      // Modification dynamique : envoi au backend et base de données
      const nomCompletApres = getNomCompletCoach({
        ...coachEnEdition,
        ...nouveauCoach,
      } as Coach);
      try {
        const body: Record<string, unknown> = {
          nom: nouveauCoach.nom.trim(),
          prenom: nouveauCoach.prenom.trim(),
          email: nouveauCoach.email.trim(),
          tel: nouveauCoach.tel?.trim() || "",
          specialites: nouveauCoach.specialites,
          sallesAssignees: [],
        };
        if (nouveauCoach.mdp?.trim()) {
          body.password = nouveauCoach.mdp.trim();
        }
        await api.put(`/api/coaches/${coachEnEdition.id}`, body);
        await refetchCoachs();
        toast({
          title: "Coach modifié",
          description: `Les informations de ${nomCompletApres} ont été mises à jour dans la base de données.`,
        });
        fermerDialogCoach();
      } catch (err: unknown) {
        const msg = err && typeof err === "object" && "message" in err ? String((err as { message: string }).message) : "Erreur lors de la modification du coach.";
        toast({
          variant: "destructive",
          title: "Erreur",
          description: msg,
        });
      }
      return;
    } else {
      // Création via API
      const nomComplet = `${nouveauCoach.prenom} ${nouveauCoach.nom}`.trim() || nouveauCoach.nom;
      const password = nouveauCoach.mdp?.trim() || "Coach123!";
      try {
        await api.post("/api/coaches", {
          nom: nouveauCoach.nom.trim(),
          prenom: nouveauCoach.prenom.trim(),
          email: nouveauCoach.email.trim(),
          password,
          tel: nouveauCoach.tel?.trim() || "",
          specialites: nouveauCoach.specialites,
          sallesAssignees: [],
        });
        await refetchCoachs();
        toast({
          title: "Coach ajouté",
          description: `${nomComplet} a été ajouté à la liste des coaches.`,
        });
        fermerDialogCoach();
      } catch (err: unknown) {
        const msg = err && typeof err === "object" && "message" in err ? String((err as { message: string }).message) : "Erreur lors de l'ajout du coach.";
        toast({
          variant: "destructive",
          title: "Erreur",
          description: msg,
        });
      }
      return;
    }
  };

  const handleSupprimerCoach = async (coach: Coach) => {
    const nomComplet = getNomCompletCoach(coach);
    const ok = window.confirm(
      `Supprimer ${nomComplet} ? Les séances existantes garderont l'ancien nom.`
    );
    if (!ok) return;
    const userId = coach.user_id;
    if (!userId) {
      toast({
        variant: "destructive",
        title: "Erreur",
        description: "Impossible de supprimer : aucun user_id associé au coach.",
      });
      return;
    }
    try {
      await api.delete(`/api/users/${userId}`);
      await refetchCoachs();
      toast({
        title: "Coach supprimé",
        description: `${nomComplet} a été supprimé de la liste.`,
      });
    } catch (err: unknown) {
      const msg = err && typeof err === "object" && "message" in err ? String((err as { message: string }).message) : "Erreur lors de la suppression.";
      toast({
        variant: "destructive",
        title: "Erreur",
        description: msg,
      });
    }
  };

  const handleValider = async (inscription: Inscription) => {
    if (!inscription.id.startsWith("ins-")) {
      toast({
        variant: "destructive",
        title: "Impossible de valider",
        description: "Cet élément ne provient pas de la base. Pour les nouveaux membres, utilisez la page « Demandes d'inscription ».",
      });
      return;
    }
    if (!inscription.certificatMedical) {
      toast({
        variant: "destructive",
        title: "Certificat manquant",
        description: "Le certificat médical est obligatoire. Statut reste « En attente de pièces ».",
      });
      setInscriptions((prev) =>
        prev.map((i) =>
          i.id === inscription.id
            ? {
                ...i,
                statut: "en_attente_pieces" as const,
                piecesManquantes: ["Certificat médical"],
              }
            : i
        )
      );
      return;
    }
    try {
      await api.put(`/api/inscriptions/${inscription.id}/validate`);
      await refetchInscriptions();
      toast({
        title: "Dossier validé",
        description: `${inscription.prenom} ${inscription.nom} a été validé avec succès.`,
      });
    } catch (err: unknown) {
      const e = err as { message?: string; status?: number };
      const msg = e?.message ?? "Erreur lors de la validation.";
      toast({
        variant: "destructive",
        title: "Erreur",
        description: msg,
      });
    }
  };


  const handleRejeter = async (inscription: Inscription) => {
    if (!inscription.id.startsWith("ins-")) {
      toast({
        variant: "destructive",
        title: "Impossible de rejeter",
        description: "Cet élément ne provient pas de la base. Utilisez la page « Demandes d'inscription » pour les refus.",
      });
      return;
    }
    try {
      await api.put(`/api/inscriptions/${inscription.id}/reject`, {});
      await refetchInscriptions();
      toast({
        variant: "destructive",
        title: "Dossier rejeté",
        description: `Le dossier de ${inscription.prenom} ${inscription.nom} a été rejeté.`,
      });
    } catch (err: unknown) {
      const e = err as { message?: string };
      toast({
        variant: "destructive",
        title: "Erreur",
        description: e?.message ?? "Erreur lors du rejet.",
      });
    }
  };

  // Gestion des séances
  const ouvrirDialogSeance = (seance?: Seance) => {
    if (seance) {
      setSeanceEnEdition(seance);
      setNouvelleSeance({
        activite: seance.activite,
        coach: seance.coach,
        salle: seance.salle,
        date: seance.date,
        heureDebut: seance.heureDebut,
        heureFin: seance.heureFin,
        capaciteMax: seance.capaciteMax ?? 20,
        inscrits: seance.inscrits ?? 0,
      });
    } else {
      setSeanceEnEdition(null);
      setNouvelleSeance({
        activite: "musculation",
        coach: "",
        salle: "",
        date: format(new Date(), "yyyy-MM-dd"),
        heureDebut: "09:00",
        heureFin: "10:00",
        capaciteMax: 20,
        inscrits: 0,
      });
    }
    setConflitDetecte(null);
    setSeanceDialogOpen(true);
  };

  const fermerDialogSeance = () => {
    setSeanceDialogOpen(false);
    setSeanceEnEdition(null);
    setConflitDetecte(null);
  };

  const verifierConflit = () => {
    const resultat = validerSeance(seances, nouvelleSeance, seanceEnEdition?.id);
    if (!resultat.valide) {
      const conflitResult = resultat as { valide: false; conflit: ConflitCoach };
      setConflitDetecte(conflitResult.conflit);
      return false;
    }
    setConflitDetecte(null);
    return true;
  };

  // Vérifier si le coach est spécialisé dans l'activité (vérifie parmi ses 1-2 spécialités)
  const verifierSpecialiteCoach = (coachNom: string, activite: SportId): boolean => {
    const coach = coachs.find((c) => getNomCompletCoach(c) === coachNom);
    if (!coach) return false;
    
    const specialiteRequise = mappingActiviteSpecialite[activite];
    if (!specialiteRequise) return true; // Si pas de mapping, on accepte
    
    // Vérifier si le coach a la spécialité requise parmi ses spécialités (1-2 max)
    return coach.specialites.includes(specialiteRequise);
  };

  // Vérifier si le coach est disponible au jour et à l'heure de la séance
  const verifierDisponibiliteCoach = (coachNom: string, date: string, heureDebut: string, heureFin: string): boolean => {
    const coach = coachs.find((c) => getNomCompletCoach(c) === coachNom);
    if (!coach || !coach.disponibilites || coach.disponibilites.length === 0) {
      // Si pas de disponibilités définies, on accepte (pour compatibilité)
      return true;
    }

    const dateSeance = new Date(date);
    const jourSemaine = dateSeance.getDay(); // 0 = Dimanche, 1 = Lundi, etc.

    // Vérifier si le coach a une disponibilité ce jour-là
    const disponibiliteJour = coach.disponibilites.find((d) => d.jourSemaine === jourSemaine);
    if (!disponibiliteJour) {
      return false; // Pas disponible ce jour
    }

    // Vérifier si les heures de la séance sont dans la plage de disponibilité
    const heureDebutSeance = heureDebut.split(":").map(Number);
    const heureFinSeance = heureFin.split(":").map(Number);
    const heureDebutDispo = disponibiliteJour.heureDebut.split(":").map(Number);
    const heureFinDispo = disponibiliteJour.heureFin.split(":").map(Number);

    const minutesDebutSeance = heureDebutSeance[0] * 60 + heureDebutSeance[1];
    const minutesFinSeance = heureFinSeance[0] * 60 + heureFinSeance[1];
    const minutesDebutDispo = heureDebutDispo[0] * 60 + heureDebutDispo[1];
    const minutesFinDispo = heureFinDispo[0] * 60 + heureFinDispo[1];

    // La séance doit commencer après le début de la disponibilité et finir avant la fin
    return minutesDebutSeance >= minutesDebutDispo && minutesFinSeance <= minutesFinDispo;
  };

  const handleSauvegarderSeance = async () => {
    if (!nouvelleSeance.coach || !nouvelleSeance.salle) {
      toast({
        variant: "destructive",
        title: "Champs requis",
        description: "Veuillez remplir tous les champs obligatoires.",
      });
      return;
    }

    // Valider que la date n'est pas dans le passé
    const dateSeance = new Date(nouvelleSeance.date);
    const aujourdhui = new Date();
    aujourdhui.setHours(0, 0, 0, 0);
    dateSeance.setHours(0, 0, 0, 0);
    
    if (dateSeance < aujourdhui) {
      toast({
        variant: "destructive",
        title: "Date invalide",
        description: "Impossible de créer une séance dans le passé. Veuillez sélectionner une date future.",
      });
      return;
    }

    // Vérifier la spécialité du coach
    if (!verifierSpecialiteCoach(nouvelleSeance.coach, nouvelleSeance.activite)) {
      const coach = coachs.find((c) => getNomCompletCoach(c) === nouvelleSeance.coach);
      const specialiteRequise = mappingActiviteSpecialite[nouvelleSeance.activite];
      toast({
        variant: "destructive",
        title: "Spécialité incompatible",
        description: `Le coach ${nouvelleSeance.coach} est spécialisé en "${coach?.specialites.join(", ")}" mais l'activité "${coursData[nouvelleSeance.activite].nom}" nécessite la spécialité "${specialiteRequise}".`,
      });
      return;
    }

    // Vérifier la disponibilité du coach
    if (!verifierDisponibiliteCoach(nouvelleSeance.coach, nouvelleSeance.date, nouvelleSeance.heureDebut, nouvelleSeance.heureFin)) {
      toast({
        variant: "destructive",
        title: "Coach non disponible",
        description: `Le coach ${nouvelleSeance.coach} n'est pas disponible à cette date et heure. Veuillez vérifier ses disponibilités.`,
      });
      return;
    }

    if (!verifierConflit()) {
      toast({
        variant: "destructive",
        title: "Conflit détecté",
        description: conflitDetecte?.message || "Le coach est déjà assigné à une autre séance à ce moment.",
      });
      return;
    }

    if (seanceEnEdition) {
      const coach = coachs.find((c) => getNomCompletCoach(c) === nouvelleSeance.coach);
      const coach_id = coach?.id;
      if (!coach_id) {
        toast({
          variant: "destructive",
          title: "Coach invalide",
          description: "Veuillez sélectionner un coach.",
        });
        return;
      }
      try {
        await api.put(`/api/seances/${seanceEnEdition.id}`, {
          activite: nouvelleSeance.activite,
          coach_id,
          salle: nouvelleSeance.salle,
          date: nouvelleSeance.date,
          heure_debut: nouvelleSeance.heureDebut,
          heure_fin: nouvelleSeance.heureFin,
          capacite_max: nouvelleSeance.capaciteMax ?? 20,
        });
        await refetchSeances();
        toast({
          title: "Séance modifiée",
          description: `La séance de ${coursData[nouvelleSeance.activite].nom} a été modifiée avec succès.`,
        });
        fermerDialogSeance();
      } catch (err: unknown) {
        const e = err as { message?: string };
        toast({
          variant: "destructive",
          title: "Erreur",
          description: e?.message ?? "Erreur lors de la modification de la séance.",
        });
      }
      return;
    } else {
      const coach = coachs.find((c) => getNomCompletCoach(c) === nouvelleSeance.coach);
      const coach_id = coach?.id;
      if (!coach_id) {
        toast({
          variant: "destructive",
          title: "Coach invalide",
          description: "Veuillez sélectionner un coach.",
        });
        return;
      }
      try {
        await api.post("/api/seances", {
          activite: nouvelleSeance.activite,
          coach_id,
          salle: nouvelleSeance.salle,
          date: nouvelleSeance.date,
          heure_debut: nouvelleSeance.heureDebut,
          heure_fin: nouvelleSeance.heureFin,
          capacite_max: nouvelleSeance.capaciteMax ?? 20,
        });
        await refetchSeances();
        toast({
          title: "Séance créée",
          description: `La séance de ${coursData[nouvelleSeance.activite].nom} a été créée avec succès.`,
        });
        fermerDialogSeance();
      } catch (err: unknown) {
        const e = err as { message?: string };
        toast({
          variant: "destructive",
          title: "Erreur",
          description: e?.message ?? "Erreur lors de la création de la séance.",
        });
      }
      return;
    }
    fermerDialogSeance();
  };

  const handleSupprimerSeance = async (seance: Seance) => {
    try {
      await api.delete(`/api/seances/${seance.id}`);
      await refetchSeances();
      toast({
        title: "Séance supprimée",
        description: `La séance de ${coursData[seance.activite].nom} a été supprimée.`,
      });
    } catch (err: unknown) {
      const e = err as { message?: string };
      toast({
        variant: "destructive",
        title: "Erreur",
        description: e?.message ?? "Impossible de supprimer la séance.",
      });
    }
  };

  const formatDate = (dateStr: string) =>
    format(new Date(dateStr), "d MMM yyyy", { locale: fr });

  if (adminTab === "dashboard") {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <main className="pt-24 pb-20">
          <div className="container mx-auto px-4 lg:px-8">
            <AdminDashboard
              admin={{
                nom: user?.nom ?? "Admin",
                prenom: user?.prenom ?? "",
                email: user?.email ?? "",
                role: user?.role ?? "admin",
              }}
              abonnements={abonnements}
              inscriptions={inscriptionsEnBase}
              reports={reports}
              reservations={reservations}
              seances={seances}
              kpis={{
                demandesInscription: demandesEnAttenteCount,
                dossiersAValider: aValider,
                dossiersPiecesManquantes: aPieces,
                abonnementsARenouveler: abonnementsExpirant,
              }}
            />
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="pt-24 pb-20">
        <div className="container mx-auto px-4 lg:px-8">
          {/* Header */}
          <div className="mb-6 flex items-center gap-3">
            <div className="w-11 h-11 rounded-lg bg-primary/15 flex items-center justify-center border border-primary/30">
              <Shield className="w-5 h-5 text-primary" />
            </div>
            <div>
              <p className="text-primary uppercase tracking-[0.22em] text-xs font-semibold">Administration</p>
              <h1 className="font-display text-3xl md:text-4xl font-bold leading-none">
                Espace <span className="text-gradient-gold">Admin</span>
              </h1>
            </div>
          </div>

          <div className="rounded-2xl border border-border/70 bg-card/35 p-4 md:p-6 mb-8">

            <Tabs
              value={adminTab}
              onValueChange={(v) => {
                setAdminTab(v);
                navigate(`/admin#${v}`, { replace: true });
                if (v === "signalements") {
                  const n = getReportsEnAttente().length;
                  if (n > 0) markAsConsulted("signalements", n);
                }
                if (v === "validations") {
                  const n = inscriptions.filter(
                    (i) => i.statut !== "valide" && i.statut !== "rejete"
                  ).length;
                  if (n > 0) markAsConsulted("demandes", n);
                }
                if (v === "planning") {
                  const n = seances.filter(
                    (s) => new Date(s.date + "T" + s.heureDebut) >= new Date()
                  ).length;
                  if (n > 0) markAsConsulted("seances_admin", n);
                }
              }}
              className="w-full"
            >
              <TabsList className="grid w-full grid-cols-2 xl:grid-cols-5 gap-1.5 h-auto bg-secondary/65 p-1 rounded-xl mb-8 max-w-[1150px]">
                <TabsTrigger
                  value="validations"
                  className="h-auto justify-start gap-2 px-4 py-3 rounded-lg data-[state=active]:bg-background data-[state=active]:text-foreground"
                >
                  <FileCheck className="w-4 h-4" />
                  Validations
                </TabsTrigger>
                <TabsTrigger
                  value="coachs"
                  className="h-auto justify-start gap-2 px-4 py-3 rounded-lg data-[state=active]:bg-background data-[state=active]:text-foreground"
                >
                  <User className="w-4 h-4" />
                  Gestion des coaches
                </TabsTrigger>
                <TabsTrigger
                  value="planning"
                  className="h-auto justify-start gap-2 px-4 py-3 rounded-lg data-[state=active]:bg-background data-[state=active]:text-foreground"
                >
                  <Calendar className="w-4 h-4" />
                  Planning
                </TabsTrigger>
                <TabsTrigger
                  value="signalements"
                  className="h-auto justify-start gap-2 px-4 py-3 rounded-lg data-[state=active]:bg-background data-[state=active]:text-foreground"
                >
                  <AlertTriangle className="w-4 h-4" />
                  Signalements
                </TabsTrigger>
                <TabsTrigger
                  value="modification"
                  className="h-auto justify-start gap-2 px-4 py-3 rounded-lg data-[state=active]:bg-background data-[state=active]:text-foreground"
                >
                  <Edit className="w-4 h-4" />
                  Modification
                </TabsTrigger>
              </TabsList>

              <TabsContent value="validations" id="validations">
                <h2 className="font-display text-xl font-bold mb-4">
                  Pipeline d'inscription numérique - Validation des dossiers et demandes d'abonnement
                </h2>
                <p className="text-muted-foreground mb-6">
                  Consultez ici les dossiers et les documents. 
                  Les actions « Accepter / Refuser » des nouveaux membres se font dans la page Demandes d'inscription.
                </p>

                <div className="rounded-lg border border-border overflow-hidden">
                  <Table>
                    <TableHeader>
                      <TableRow className="border-border hover:bg-transparent">
                        <TableHead>Candidat</TableHead>
                        <TableHead>Soumission</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead>Documents</TableHead>
                        <TableHead>Statut</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {inscriptionsEnBase.filter((i) => i.statut !== "valide" && i.statut !== "rejete").length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                            Aucun dossier en attente.
                          </TableCell>
                        </TableRow>
                      ) : (
                        inscriptionsEnBase
                          .filter((i) => i.statut !== "valide" && i.statut !== "rejete")
                          .map((inscription) => (
                          <TableRow key={inscription.id} className="border-border">
                            <TableCell>
                              <div>
                                <p className="font-semibold">
                                  {inscription.prenom} {inscription.nom}
                                </p>
                                <p className="text-xs text-muted-foreground">{inscription.email}</p>
                                <p className="text-xs text-muted-foreground">{inscription.telephone}</p>
                              </div>
                            </TableCell>
                            <TableCell>{formatDate(inscription.dateSoumission)}</TableCell>
                            <TableCell>
                              {inscription.typeAbonnementDemande ? (
                                <Badge variant="secondary" className="text-xs">
                                  {inscription.typeAbonnementDemande}
                                </Badge>
                              ) : (
                                <span className="text-xs text-muted-foreground">Nouvelle inscription</span>
                              )}
                            </TableCell>
                            <TableCell>
                              <div className="flex flex-wrap gap-1 text-xs">
                                <Badge
                                  variant={inscription.photo ? "secondary" : "destructive"}
                                  className="text-xs"
                                >
                                  Photo
                                </Badge>
                                <Badge
                                  variant={inscription.certificatMedical ? "secondary" : "destructive"}
                                  className="text-xs"
                                >
                                  Certificat
                                </Badge>
                                <Badge
                                  variant={inscription.assurance ? "secondary" : "outline"}
                                  className="text-xs"
                                >
                                  Assurance
                                </Badge>
                              </div>
                              {inscription.piecesManquantes && (
                                <p className="text-xs text-orange-500 mt-1">
                                  Manquant: {inscription.piecesManquantes.join(", ")}
                                </p>
                              )}
                            </TableCell>
                            <TableCell>
                              <Badge
                                variant="outline"
                                className={statutConfig[inscription.statut].className}
                              >
                                {statutConfig[inscription.statut].label}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="flex justify-end gap-2 flex-wrap">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => setDocumentsInscriptionDialog(inscription)}
                                >
                                  Voir documents
                                </Button>
                                {(inscription.statut === "en_attente_validation" || inscription.statut === "en_attente_pieces") && (
                                  <Button size="sm" asChild>
                                    <Link to="/demandes-inscription">Gérer dans Demandes</Link>
                                  </Button>
                                )}
                              </div>
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              </TabsContent>

              <TabsContent value="modification" id="modification">
                <h2 className="font-display text-xl font-bold mb-4">Parametres de modification</h2>
                <p className="text-muted-foreground mb-6">
                  Modifiez ici les informations affichees dans la section A propos de la salle.
                </p>

                <Card className="border border-border/70 bg-card/85 mb-6">
                  <CardHeader>
                    <CardTitle className="text-2xl">Modifier la section "A propos de la salle"</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {siteSettingsLoading ? (
                      <p className="text-sm text-muted-foreground">Chargement des informations...</p>
                    ) : (
                      <>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div className="space-y-2">
                            <Label htmlFor="site-nom">Nom de la salle</Label>
                            <Input
                              id="site-nom"
                              value={siteSettings.nom}
                              onChange={(e) => setSiteSettings((prev) => ({ ...prev, nom: e.target.value }))}
                            />
                          </div>
                          <div className="space-y-2">
                            <Label htmlFor="site-telephone">Numero de telephone</Label>
                            <Input
                              id="site-telephone"
                              value={siteSettings.telephone}
                              onChange={(e) => setSiteSettings((prev) => ({ ...prev, telephone: e.target.value }))}
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div className="space-y-2">
                            <Label htmlFor="site-adresse">Adresse</Label>
                            <Input
                              id="site-adresse"
                              value={siteSettings.adresse}
                              onChange={(e) => setSiteSettings((prev) => ({ ...prev, adresse: e.target.value }))}
                            />
                          </div>
                          <div className="space-y-2">
                            <Label htmlFor="site-ville">Ville</Label>
                            <Input
                              id="site-ville"
                              value={siteSettings.ville}
                              onChange={(e) => setSiteSettings((prev) => ({ ...prev, ville: e.target.value }))}
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div className="space-y-2">
                            <Label htmlFor="site-email">Email contact</Label>
                            <Input
                              id="site-email"
                              value={siteSettings.email}
                              onChange={(e) => setSiteSettings((prev) => ({ ...prev, email: e.target.value }))}
                            />
                          </div>
                          <div className="space-y-2">
                            <Label htmlFor="site-horaires">Horaires</Label>
                            <Input
                              id="site-horaires"
                              value={siteSettings.horaires}
                              onChange={(e) => setSiteSettings((prev) => ({ ...prev, horaires: e.target.value }))}
                            />
                          </div>
                        </div>

                        <div className="space-y-2">
                          <Label htmlFor="site-about">Texte A propos</Label>
                          <Textarea
                            id="site-about"
                            value={siteSettings.aboutText}
                            onChange={(e) => setSiteSettings((prev) => ({ ...prev, aboutText: e.target.value }))}
                            rows={4}
                          />
                        </div>

                        <div className="space-y-2">
                          <Label htmlFor="site-link">Coordonnees Google Maps (lien)</Label>
                          <Input
                            id="site-link"
                            value={siteSettings.googleMapsLink}
                            onChange={(e) => setSiteSettings((prev) => ({ ...prev, googleMapsLink: e.target.value }))}
                          />
                        </div>

                        <div className="space-y-2">
                          <Label htmlFor="site-embed">Coordonnees Google Maps (embed iframe)</Label>
                          <Input
                            id="site-embed"
                            value={siteSettings.googleMapsEmbedUrl}
                            onChange={(e) => setSiteSettings((prev) => ({ ...prev, googleMapsEmbedUrl: e.target.value }))}
                          />
                        </div>

                        <div className="flex justify-end">
                          <Button
                            onClick={async () => {
                              setSiteSettingsSaving(true);
                              try {
                                const res = await api.put<{ success: boolean; message?: string }>("/api/site-settings", siteSettings);
                                if (res.success) {
                                  toast({
                                    title: "Informations mises a jour",
                                    description: "La section A propos de la salle a ete enregistree.",
                                  });
                                }
                              } catch (err) {
                                const e = err as { message?: string };
                                toast({
                                  variant: "destructive",
                                  title: "Erreur",
                                  description: e?.message ?? "Impossible d'enregistrer les informations.",
                                });
                              } finally {
                                setSiteSettingsSaving(false);
                              }
                            }}
                            disabled={siteSettingsSaving}
                          >
                            {siteSettingsSaving ? "Enregistrement..." : "Enregistrer"}
                          </Button>
                        </div>
                      </>
                    )}
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="coachs" className="mt-0">
                <div className="flex items-center justify-between mb-6">
                  <div>
                    <h2 className="font-display text-xl font-bold mb-2">Gestion des coaches</h2>
                    <p className="text-muted-foreground">
                      Ajoutez, modifiez ou supprimez les coaches disponibles pour le planning. Les modifications seront reflétées dans le sélecteur de coach lors de la création de séances.
                    </p>
                  </div>
                  <Button onClick={() => ouvrirDialogCoach()} className="flex items-center gap-2">
                    <Plus className="w-4 h-4" />
                    Ajouter un coach
                  </Button>
                </div>

                {/* Liste des coachs existants */}
                <div className="rounded-lg border border-border overflow-hidden">
                  <Table>
                    <TableHeader>
                      <TableRow className="border-border hover:bg-transparent">
                        <TableHead>Nom complet</TableHead>
                        <TableHead>Email</TableHead>
                        <TableHead>Téléphone</TableHead>
                        <TableHead>Spécialité</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {coachs.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={5} className="text-center text-muted-foreground py-8">
                            <User className="w-12 h-12 text-muted-foreground/50 mx-auto mb-3" />
                            <p>Aucun coach défini pour le moment.</p>
                            <p className="text-sm mt-1">Cliquez sur "Ajouter un coach" pour commencer.</p>
                          </TableCell>
                        </TableRow>
                      ) : (
                        coachs.map((coach) => (
                          <TableRow key={coach.id} className="border-border">
                            <TableCell className="font-medium">
                              <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-full bg-primary/15 overflow-hidden flex items-center justify-center">
                                  {coach.profile_photo_path ? (
                                    <img
                                      src={getDocumentUrl(coach.profile_photo_path)}
                                      alt={`Photo ${getNomCompletCoach(coach)}`}
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    <span className="text-sm font-semibold text-primary">
                                      {coach.prenom?.charAt(0)}{coach.nom?.charAt(0)}
                                    </span>
                                  )}
                                </div>
                                <span>{getNomCompletCoach(coach)}</span>
                              </div>
                            </TableCell>
                            <TableCell>{coach.email}</TableCell>
                            <TableCell>{coach.tel || "-"}</TableCell>
                            <TableCell>{coach.specialites.join(", ") || "-"}</TableCell>
                            <TableCell className="text-right">
                              <div className="flex justify-end gap-2">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => setCoachConsultationDialog(coach)}
                                  title="Consulter le profil"
                                >
                                  Consulter
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => ouvrirDialogCoach(coach)}
                                  title="Modifier le coach"
                                >
                                  <Edit className="w-4 h-4 mr-1" />
                                  Modifier
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="text-destructive hover:text-destructive"
                                  onClick={() => handleSupprimerCoach(coach)}
                                  title="Supprimer le coach"
                                >
                                  <Trash2 className="w-4 h-4 mr-1" />
                                  Supprimer
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              </TabsContent>

              <TabsContent value="planning" id="planning" className="mt-0">
                <div className="flex items-center justify-between mb-6">
                  <div>
                    <h2 className="font-display text-xl font-bold mb-2">Planification des séances</h2>
                    <p className="text-muted-foreground">
                      Gérez les séances: activité, coach, salle et horaire. Le système empêche les conflits de planning.
                    </p>
                  </div>
                  <Button onClick={() => ouvrirDialogSeance()} className="flex items-center gap-2">
                    <Plus className="w-4 h-4" />
                    Ajouter une séance
                  </Button>
                </div>

                <div className="mb-8">
                  <CalendarPreview embedded />
                </div>

                <div className="rounded-lg border border-border overflow-hidden">
                  <Table>
                    <TableHeader>
                      <TableRow className="border-border hover:bg-transparent">
                        <TableHead>Date</TableHead>
                        <TableHead>Horaire</TableHead>
                        <TableHead>Activité</TableHead>
                        <TableHead>Coach</TableHead>
                        <TableHead>Salle</TableHead>
                        <TableHead>Capacité</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {seances.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                            Aucune séance planifiée. Cliquez sur "Ajouter une séance" pour commencer.
                          </TableCell>
                        </TableRow>
                      ) : (
                        [...seances]
                          .sort((a, b) => {
                            const dateCompare = a.date.localeCompare(b.date);
                            if (dateCompare !== 0) return dateCompare;
                            return a.heureDebut.localeCompare(b.heureDebut);
                          })
                          .map((seance) => (
                            <TableRow key={seance.id} className="border-border">
                              <TableCell className="font-medium">{formatDate(seance.date)}</TableCell>
                              <TableCell>
                                <div className="flex items-center gap-1 text-sm">
                                  <Clock className="w-3 h-3 text-muted-foreground" />
                                  {seance.heureDebut} - {seance.heureFin}
                                </div>
                              </TableCell>
                              <TableCell>
                                <Badge variant="secondary">{coursData[seance.activite]?.nom ?? seance.activite}</Badge>
                              </TableCell>
                              <TableCell>
                                <div className="flex items-center gap-1 text-sm">
                                  <User className="w-3 h-3 text-muted-foreground" />
                                  {seance.coach}
                                </div>
                              </TableCell>
                              <TableCell>
                                <div className="flex items-center gap-1 text-sm">
                                  <MapPin className="w-3 h-3 text-muted-foreground" />
                                  {seance.salle}
                                </div>
                              </TableCell>
                              <TableCell>
                                {seance.inscrits ?? 0} / {seance.capaciteMax ?? "-"}
                              </TableCell>
                              <TableCell className="text-right">
                                <div className="flex justify-end gap-2">
                                  <Button size="sm" variant="ghost" onClick={() => ouvrirDialogSeance(seance)}>
                                    <Edit className="w-4 h-4" />
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    className="text-destructive hover:text-destructive"
                                    onClick={() => handleSupprimerSeance(seance)}
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </Button>
                                </div>
                              </TableCell>
                            </TableRow>
                          ))
                      )}
                    </TableBody>
                  </Table>
                </div>

                <div className="mt-8 pt-8 border-t border-border">
                  <h3 className="font-display text-lg font-bold mb-4">Réservations des membres</h3>
                  <p className="text-muted-foreground text-sm mb-6">
                    Consultez toutes les réservations effectuées par les membres pour les séances.
                  </p>

                  {reservations.length === 0 ? (
                    <div className="text-center py-8 text-muted-foreground">
                      <Calendar className="w-12 h-12 mx-auto mb-4 opacity-50" />
                      <p className="font-medium">Aucune réservation</p>
                      <p className="text-sm mt-2">Aucun membre n'a encore réservé de séance.</p>
                    </div>
                  ) : (
                    <div className="rounded-lg border border-border overflow-hidden">
                      <Table>
                        <TableHeader>
                          <TableRow className="border-border hover:bg-transparent">
                            <TableHead>Membre</TableHead>
                            <TableHead>Séance</TableHead>
                            <TableHead>Date séance</TableHead>
                            <TableHead>Horaire</TableHead>
                            <TableHead>Coach</TableHead>
                            <TableHead>Salle</TableHead>
                            <TableHead>Date réservation</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {[...reservations]
                            .sort((a, b) => {
                              const dateCompare = a.dateSeance.localeCompare(b.dateSeance);
                              if (dateCompare !== 0) return dateCompare;
                              return a.heureDebut.localeCompare(b.heureDebut);
                            })
                            .map((reservation) => {
                              const activiteLabel = coursData[reservation.activite as SportId]?.nom ?? reservation.activite;
                              return (
                                <TableRow key={reservation.id} className="border-border">
                                  <TableCell className="font-medium">{reservation.membreNom || `Membre #${reservation.membreId}`}</TableCell>
                                  <TableCell>
                                    <Badge variant="secondary">{activiteLabel}</Badge>
                                  </TableCell>
                                  <TableCell>{formatDate(reservation.dateSeance)}</TableCell>
                                  <TableCell>
                                    <div className="flex items-center gap-1 text-sm">
                                      <Clock className="w-3 h-3 text-muted-foreground" />
                                      {reservation.heureDebut} - {reservation.heureFin}
                                    </div>
                                  </TableCell>
                                  <TableCell>
                                    <div className="flex items-center gap-1 text-sm">
                                      <User className="w-3 h-3 text-muted-foreground" />
                                      {reservation.coach}
                                    </div>
                                  </TableCell>
                                  <TableCell>
                                    <div className="flex items-center gap-1 text-sm">
                                      <MapPin className="w-3 h-3 text-muted-foreground" />
                                      {reservation.salle}
                                    </div>
                                  </TableCell>
                                  <TableCell className="text-sm text-muted-foreground">{formatDate(reservation.dateReservation)}</TableCell>
                                </TableRow>
                              );
                            })}
                        </TableBody>
                      </Table>
                    </div>
                  )}
                </div>
              </TabsContent>

              <TabsContent value="signalements" id="signalements">
                <div className="flex items-center justify-between mb-6">
                  <div>
                    <h2 className="font-display text-xl font-bold mb-2">Gestion des signalements</h2>
                    <p className="text-muted-foreground">
                      Consultez et répondez aux signalements envoyés par les membres et les coaches.
                    </p>
                  </div>
                  <Badge variant="outline" className="bg-amber-500/20 text-amber-500 border-amber-500/30">
                    {getReportsEnAttente().length} en attente
                  </Badge>
                </div>

                {reports.length === 0 ? (
                  <div className="text-center py-12 text-muted-foreground">
                    <AlertTriangle className="w-12 h-12 mx-auto mb-4 opacity-50" />
                    <p className="font-medium text-lg">Aucun signalement</p>
                    <p className="text-sm mt-2">Aucun signalement n'a été envoyé pour le moment.</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {reports
                      .sort((a, b) => {
                        // Prioriser les signalements en attente
                        if (a.statut === "en_attente" && b.statut !== "en_attente") return -1;
                        if (a.statut !== "en_attente" && b.statut === "en_attente") return 1;
                        // Ensuite trier par date (plus récent en premier)
                        return b.dateCreation.localeCompare(a.dateCreation);
                      })
                      .map((report) => (
                        <Card key={report.id} className="bg-secondary/30 border-border">
                          <CardContent className="p-4">
                            <div className="flex items-start justify-between">
                              <div className="flex-1">
                                <div className="flex items-center gap-2 mb-2">
                                  <p className="font-semibold">{report.titre}</p>
                                  <Badge
                                    variant="outline"
                                    className={statutReportConfig[report.statut].className}
                                  >
                                    {statutReportConfig[report.statut].label}
                                  </Badge>
                                  <Badge variant="secondary" className="text-xs">
                                    {report.auteurRole === "membre" ? "Membre" : "Coach"}
                                  </Badge>
                                </div>
                                <p className="text-sm text-muted-foreground mb-1">
                                  <strong>Auteur:</strong> {report.auteurNom} ({report.auteurEmail})
                                </p>
                                <p className="text-sm text-muted-foreground mb-1">
                                  <strong>Type:</strong> {typesReportConfig[report.type].label}
                                </p>
                                <p className="text-sm text-muted-foreground mb-2">
                                  {report.description}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  Envoyé le {formatDate(report.dateCreation)}
                                </p>
                                {report.reponseAdmin && (
                                  <div className="mt-3 p-3 bg-primary/10 rounded-lg border border-primary/20">
                                    <p className="text-xs font-semibold text-primary mb-1">
                                      Votre réponse:
                                    </p>
                                    <p className="text-sm">{report.reponseAdmin}</p>
                                    {report.dateReponse && (
                                      <p className="text-xs text-muted-foreground mt-1">
                                        Le {formatDate(report.dateReponse)}
                                      </p>
                                    )}
                                  </div>
                                )}
                              </div>
                              <div className="flex flex-col gap-2 ml-4">
                                {report.statut === "en_attente" && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => {
                                      setReportEnCours(report.id);
                                      setReponseReport("");
                                      setStatutReport("en_cours");
                                    }}
                                  >
                                    <MessageSquare className="w-4 h-4 mr-1" />
                                    Répondre
                                  </Button>
                                )}
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="text-destructive hover:text-destructive hover:bg-destructive/10"
                                  onClick={async () => {
                                    if (!window.confirm("Supprimer ce signalement ? Cette action est irréversible.")) return;
                                    const result = await supprimerReportApi(report.id);
                                    if (result.success) {
                                      toast({ title: "Signalement supprimé", description: "Le signalement a été supprimé." });
                                    } else {
                                      toast({ title: "Erreur", description: result.message ?? "Impossible de supprimer.", variant: "destructive" });
                                    }
                                  }}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </Button>
                                <Select
                                  value={report.statut}
                                  onValueChange={async (value) => {
                                    const result = await repondreReport(report.id, {
                                      reponse_admin: report.reponseAdmin ?? "",
                                      statut: value as StatutReport,
                                    });
                                    if (result.success) {
                                      toast({
                                        title: "Statut mis à jour",
                                        description: `Le statut du signalement a été changé en "${statutReportConfig[value as StatutReport].label}".`,
                                      });
                                    } else {
                                      toast({
                                        title: "Erreur",
                                        description: result.message ?? "Impossible de mettre à jour le statut.",
                                        variant: "destructive",
                                      });
                                    }
                                  }}
                                >
                                  <SelectTrigger className="w-40">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {Object.entries(statutReportConfig).map(([key, config]) => (
                                      <SelectItem key={key} value={key}>
                                        {config.label}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      ))}
                  </div>
                )}
              </TabsContent>
            </Tabs>
          </div>

          {/* Dialog Création/Modification de séance */}
          <Dialog open={seanceDialogOpen} onOpenChange={(open) => !open && fermerDialogSeance()}>
            <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <Calendar className="w-5 h-5 text-primary" />
                  {seanceEnEdition ? "Modifier la séance" : "Nouvelle séance"}
                </DialogTitle>
                <DialogDescription>
                  Remplissez les informations de la séance. Le système vérifiera automatiquement les conflits de planning pour le coach.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 py-4">
                {coachEnEdition?.profile_photo_path && (
                  <div className="flex justify-center">
                    <img
                      src={getDocumentUrl(coachEnEdition.profile_photo_path)}
                      alt={`Photo ${coachEnEdition.prenom} ${coachEnEdition.nom}`}
                      className="w-24 h-24 rounded-full object-cover border-2 border-primary/30"
                    />
                  </div>
                )}
                <div className="grid md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Activité *</Label>
                    <Select
                      value={nouvelleSeance.activite}
                      onValueChange={(v) => {
                        setNouvelleSeance((prev) => ({ ...prev, activite: v as SportId }));
                        setConflitDetecte(null);
                      }}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {activitesAffichees.map((activiteId) => (
                          <SelectItem key={activiteId} value={activiteId}>
                            {coursData[activiteId].nom}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label>Coach *</Label>
                    <Select
                      value={nouvelleSeance.coach}
                      onValueChange={(v) => {
                        const activitesCoach = getActivitesPourCoach(v);
                        setNouvelleSeance((prev) => ({
                          ...prev,
                          coach: v,
                          activite: activitesCoach.includes(prev.activite)
                            ? prev.activite
                            : activitesCoach[0] ?? prev.activite,
                        }));
                        setConflitDetecte(null);
                        // Vérifier le conflit après un court délai
                        setTimeout(() => {
                          if (nouvelleSeance.date && nouvelleSeance.heureDebut && nouvelleSeance.heureFin) {
                            verifierConflit();
                          }
                        }, 100);
                      }}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Choisir un coach" />
                      </SelectTrigger>
                      <SelectContent>
                        {coachs.map((coach) => {
                          const nomComplet = getNomCompletCoach(coach);
                          return (
                            <SelectItem key={coach.id} value={nomComplet}>
                              {nomComplet}
                            </SelectItem>
                          );
                        })}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label>Salle *</Label>
                    <Select
                      value={nouvelleSeance.salle}
                      onValueChange={(v) => {
                        setNouvelleSeance((prev) => ({ ...prev, salle: v }));
                        setConflitDetecte(null);
                      }}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Choisir une salle" />
                      </SelectTrigger>
                      <SelectContent>
                        {sallesDisponibles.map((salle) => (
                          <SelectItem key={salle} value={salle}>
                            {salle}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label>Date *</Label>
                    <Input
                      type="date"
                      value={nouvelleSeance.date}
                      onChange={(e) => {
                        setNouvelleSeance((prev) => ({ ...prev, date: e.target.value }));
                        setConflitDetecte(null);
                        setTimeout(() => {
                          if (nouvelleSeance.coach && nouvelleSeance.heureDebut && nouvelleSeance.heureFin) {
                            verifierConflit();
                          }
                        }, 100);
                      }}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label>Heure de début *</Label>
                    <Input
                      type="time"
                      value={nouvelleSeance.heureDebut}
                      onChange={(e) => {
                        setNouvelleSeance((prev) => ({ ...prev, heureDebut: e.target.value }));
                        setConflitDetecte(null);
                        setTimeout(() => {
                          if (nouvelleSeance.coach && nouvelleSeance.date && nouvelleSeance.heureFin) {
                            verifierConflit();
                          }
                        }, 100);
                      }}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label>Heure de fin *</Label>
                    <Input
                      type="time"
                      value={nouvelleSeance.heureFin}
                      onChange={(e) => {
                        setNouvelleSeance((prev) => ({ ...prev, heureFin: e.target.value }));
                        setConflitDetecte(null);
                        setTimeout(() => {
                          if (nouvelleSeance.coach && nouvelleSeance.date && nouvelleSeance.heureDebut) {
                            verifierConflit();
                          }
                        }, 100);
                      }}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label>Capacité maximale</Label>
                    <Input
                      type="number"
                      min="1"
                      value={nouvelleSeance.capaciteMax ?? 20}
                      onChange={(e) => {
                        setNouvelleSeance((prev) => ({
                          ...prev,
                          capaciteMax: parseInt(e.target.value) || 20,
                        }));
                      }}
                    />
                  </div>

                  {seanceEnEdition && (
                    <div className="space-y-2">
                      <Label>Nombre d'inscrits</Label>
                      <Input
                        type="number"
                        min="0"
                        value={nouvelleSeance.inscrits ?? 0}
                        onChange={(e) => {
                          setNouvelleSeance((prev) => ({
                            ...prev,
                            inscrits: parseInt(e.target.value) || 0,
                          }));
                        }}
                      />
                    </div>
                  )}
                </div>

                {conflitDetecte && (
                  <div className="rounded-lg border border-destructive bg-destructive/10 p-4">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="w-5 h-5 text-destructive mt-0.5" />
                      <div>
                        <p className="font-semibold text-destructive mb-1">Conflit de planning détecté</p>
                        <p className="text-sm text-muted-foreground">{conflitDetecte.message}</p>
                        <p className="text-xs text-muted-foreground mt-2">
                          Veuillez modifier l'horaire, le coach ou la date pour résoudre le conflit.
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <DialogFooter>
                <Button variant="outline" onClick={fermerDialogSeance}>
                  Annuler
                </Button>
                <Button
                  onClick={handleSauvegarderSeance}
                  disabled={!!conflitDetecte}
                  className="bg-green-600 hover:bg-green-700"
                >
                  <Check className="w-4 h-4 mr-2" />
                  {seanceEnEdition ? "Modifier" : "Créer"} la séance
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          {/* Dialog Consultation profil coach */}
          <Dialog open={!!coachConsultationDialog} onOpenChange={(open) => !open && setCoachConsultationDialog(null)}>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>Profil coach</DialogTitle>
                <DialogDescription>
                  Consultation des informations du coach.
                </DialogDescription>
              </DialogHeader>
              {coachConsultationDialog && (
                <div className="space-y-4">
                  <div className="flex justify-center">
                    {coachConsultationDialog.profile_photo_path ? (
                      <img
                        src={getDocumentUrl(coachConsultationDialog.profile_photo_path)}
                        alt={`Photo ${getNomCompletCoach(coachConsultationDialog)}`}
                        className="w-24 h-24 rounded-full object-cover border-2 border-primary/30"
                      />
                    ) : (
                      <div className="w-24 h-24 rounded-full bg-primary/15 flex items-center justify-center text-primary font-semibold text-xl">
                        {coachConsultationDialog.prenom?.charAt(0)}{coachConsultationDialog.nom?.charAt(0)}
                      </div>
                    )}
                  </div>
                  <div className="space-y-2 text-sm">
                    <p><span className="text-muted-foreground">Nom:</span> {coachConsultationDialog.nom}</p>
                    <p><span className="text-muted-foreground">Prénom:</span> {coachConsultationDialog.prenom}</p>
                    <p><span className="text-muted-foreground">Email:</span> {coachConsultationDialog.email}</p>
                    <p><span className="text-muted-foreground">Téléphone:</span> {coachConsultationDialog.tel || "Non renseigné"}</p>
                    <p><span className="text-muted-foreground">Spécialités:</span> {coachConsultationDialog.specialites.join(", ") || "Non renseignées"}</p>
                  </div>
                </div>
              )}
            </DialogContent>
          </Dialog>

          {/* Dialog Création/Modification de coach */}
          <Dialog open={coachDialogOpen} onOpenChange={(open) => !open && fermerDialogCoach()}>
            <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <User className="w-5 h-5 text-primary" />
                  {coachEnEdition ? "Modifier le coach" : "Nouveau coach"}
                </DialogTitle>
                <DialogDescription>
                  Remplissez les informations du coach. Tous les champs marqués d'un astérisque (*) sont obligatoires.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 py-4">
                <div className="grid md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="coach-nom">
                      Nom * <span className="text-muted-foreground text-xs">(obligatoire)</span>
                    </Label>
                    <Input
                      id="coach-nom"
                      placeholder="Dupont"
                      value={nouveauCoach.nom}
                      onChange={(e) => setNouveauCoach((prev) => ({ ...prev, nom: e.target.value }))}
                      required
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="coach-prenom">
                      Prénom * <span className="text-muted-foreground text-xs">(obligatoire)</span>
                    </Label>
                    <Input
                      id="coach-prenom"
                      placeholder="Jean"
                      value={nouveauCoach.prenom}
                      onChange={(e) => setNouveauCoach((prev) => ({ ...prev, prenom: e.target.value }))}
                      required
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="coach-email">
                    Email * <span className="text-muted-foreground text-xs">(obligatoire)</span>
                  </Label>
                  <Input
                    id="coach-email"
                    type="email"
                    placeholder="jean.dupont@fitzone.com"
                    value={nouveauCoach.email}
                    onChange={(e) => setNouveauCoach((prev) => ({ ...prev, email: e.target.value }))}
                    required
                  />
                </div>

                <div className="grid md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="coach-mdp">
                      Mot de passe {coachEnEdition ? "(laisser vide pour ne pas modifier)" : "*"}
                    </Label>
                    <Input
                      id="coach-mdp"
                      type="password"
                      placeholder={coachEnEdition ? "Laisser vide" : "Mot de passe"}
                      value={nouveauCoach.mdp}
                      onChange={(e) => setNouveauCoach((prev) => ({ ...prev, mdp: e.target.value }))}
                      required={!coachEnEdition}
                    />
                    {!coachEnEdition && (
                      <p className="text-xs text-muted-foreground">
                        Le mot de passe sera utilisé pour la connexion du coach.
                      </p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="coach-tel">Téléphone</Label>
                    <Input
                      id="coach-tel"
                      type="tel"
                      placeholder="06 12 34 56 78"
                      value={nouveauCoach.tel}
                      onChange={(e) => setNouveauCoach((prev) => ({ ...prev, tel: e.target.value }))}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="coach-specialites">Spécialités * (1 à 2 maximum)</Label>
                  <div className="space-y-2">
                    {domainesSpecialite.map((domaine) => {
                      const isSelected = nouveauCoach.specialites.includes(domaine);
                      const canSelect = nouveauCoach.specialites.length < 2 || isSelected;
                      
                      return (
                        <div key={domaine} className="flex items-center space-x-2">
                          <input
                            type="checkbox"
                            id={`specialite-${domaine}`}
                            checked={isSelected}
                            disabled={!canSelect && !isSelected}
                            onChange={(e) => {
                              if (e.target.checked) {
                                if (nouveauCoach.specialites.length < 2) {
                                  setNouveauCoach((prev) => ({
                                    ...prev,
                                    specialites: [...prev.specialites, domaine],
                                  }));
                                }
                              } else {
                                setNouveauCoach((prev) => ({
                                  ...prev,
                                  specialites: prev.specialites.filter((s) => s !== domaine),
                                }));
                              }
                            }}
                            className="w-4 h-4 rounded border-border"
                          />
                          <Label
                            htmlFor={`specialite-${domaine}`}
                            className={`text-sm cursor-pointer ${!canSelect && !isSelected ? "text-muted-foreground opacity-50" : ""}`}
                          >
                            {domaine}
                          </Label>
                        </div>
                      );
                    })}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Sélectionnez 1 à 2 spécialités maximum. Un coach ne peut pas entraîner tous les domaines.
                  </p>
                  {nouveauCoach.specialites.length > 0 && (
                    <div className="mt-2 p-2 bg-primary/10 rounded-lg border border-primary/20">
                      <p className="text-xs font-semibold text-primary mb-1">Spécialités sélectionnées:</p>
                      <div className="flex flex-wrap gap-2">
                        {nouveauCoach.specialites.map((spec) => (
                          <Badge key={spec} variant="secondary" className="text-xs">
                            {spec}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <DialogFooter>
                <Button variant="outline" onClick={fermerDialogCoach}>
                  Annuler
                </Button>
                <Button onClick={handleSauvegarderCoach} className="bg-green-600 hover:bg-green-700">
                  <Check className="w-4 h-4 mr-2" />
                  {coachEnEdition ? "Modifier" : "Créer"} le coach
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>


          {/* Dialog: Répondre au signalement */}
          <Dialog
            open={reportEnCours !== null}
            onOpenChange={(open) => !open && setReportEnCours(null)}
          >
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Répondre au signalement</DialogTitle>
                <DialogDescription>
                  Répondez au signalement et mettez à jour son statut.
                </DialogDescription>
              </DialogHeader>
              {reportEnCours && (() => {
                const report = reports.find((r) => r.id === reportEnCours);
                if (!report) return null;
                return (
                  <div className="space-y-4">
                    <div className="p-4 bg-secondary/50 rounded-lg">
                      <p className="font-semibold mb-2">{report.titre}</p>
                      <p className="text-sm text-muted-foreground">{report.description}</p>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="reponse">Votre réponse</Label>
                      <Textarea
                        id="reponse"
                        placeholder="Tapez votre réponse ici..."
                        value={reponseReport}
                        onChange={(e) => setReponseReport(e.target.value)}
                        rows={4}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="statut">Statut</Label>
                      <Select value={statutReport} onValueChange={(value) => setStatutReport(value as StatutReport)}>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {Object.entries(statutReportConfig).map(([key, config]) => (
                            <SelectItem key={key} value={key}>
                              {config.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                );
              })()}
              <DialogFooter>
                <Button variant="outline" onClick={() => setReportEnCours(null)}>
                  Annuler
                </Button>
                <Button
                  onClick={async () => {
                    if (!reportEnCours) return;
                    const result = await repondreReport(reportEnCours, {
                      reponse_admin: reponseReport,
                      statut: statutReport,
                    });
                    if (result.success) {
                      toast({
                        title: "Réponse envoyée",
                        description: "Votre réponse a été enregistrée. Le membre la verra dans « Mes signalements ».",
                      });
                      setReportEnCours(null);
                      setReponseReport("");
                      setStatutReport("en_attente");
                    } else {
                      toast({
                        title: "Erreur",
                        description: result.message ?? "Impossible d'envoyer la réponse.",
                        variant: "destructive",
                      });
                    }
                  }}
                >
                  <MessageSquare className="w-4 h-4 mr-2" />
                  Envoyer la réponse
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          {/* Dialog: Voir documents / images du membre */}
          <Dialog open={!!documentsInscriptionDialog} onOpenChange={(open) => !open && setDocumentsInscriptionDialog(null)}>
            <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Documents du membre</DialogTitle>
                <DialogDescription>
                  {documentsInscriptionDialog && (
                    <span>{documentsInscriptionDialog.prenom} {documentsInscriptionDialog.nom} – {documentsInscriptionDialog.email}</span>
                  )}
                </DialogDescription>
              </DialogHeader>
              {documentsInscriptionDialog && (
                <div className="space-y-6">
                  <div className="space-y-2">
                    <p className="font-medium">Photo de profil du compte</p>
                    {documentsInscriptionDialog.userProfilePhotoPath ? (
                      <div className="rounded-lg border border-border overflow-hidden bg-muted/30 p-4 flex justify-center">
                        <img
                          src={getDocumentUrl(documentsInscriptionDialog.userProfilePhotoPath)}
                          alt="Photo de profil membre"
                          className="w-28 h-28 rounded-full object-cover border-2 border-primary/30"
                        />
                      </div>
                    ) : (
                      <p className="text-sm text-muted-foreground">Non fournie</p>
                    )}
                  </div>

                  {[
                    { label: "Photo d'identité", path: documentsInscriptionDialog.photoPath, isImage: true },
                    { label: "Certificat médical", path: documentsInscriptionDialog.certificatMedicalPath, isImage: /\.(jpe?g|png|gif|webp)$/i.test(documentsInscriptionDialog.certificatMedicalPath || "") },
                    { label: "Assurance", path: documentsInscriptionDialog.assurancePath, isImage: documentsInscriptionDialog.assurancePath ? /\.(jpe?g|png|gif|webp)$/i.test(documentsInscriptionDialog.assurancePath) : false },
                  ].map(({ label, path, isImage }) => {
                    const url = path ? getDocumentUrl(path) : null;
                    return (
                      <div key={label} className="space-y-2">
                        <p className="font-medium">{label}</p>
                        {url ? (
                          <div className="rounded-lg border border-border overflow-hidden bg-muted/30">
                            {isImage ? (
                              <a href={url} target="_blank" rel="noopener noreferrer" className="block">
                                <img src={url} alt={label} className="w-full max-h-64 object-contain" />
                              </a>
                            ) : (
                              <div className="p-4 flex items-center justify-between">
                                <span className="text-sm text-muted-foreground">Document (PDF ou image)</span>
                                <Button variant="outline" size="sm" asChild>
                                  <a href={url} target="_blank" rel="noopener noreferrer">Ouvrir</a>
                                </Button>
                              </div>
                            )}
                            <div className="px-3 py-2 border-t border-border">
                              <a href={url} target="_blank" rel="noopener noreferrer" className="text-sm text-primary hover:underline">
                                Voir / Télécharger
                              </a>
                            </div>
                          </div>
                        ) : (
                          <p className="text-sm text-muted-foreground">Non fourni</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </DialogContent>
          </Dialog>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default AdminPage;
