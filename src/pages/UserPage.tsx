import { useState, useEffect, useCallback, useRef } from "react";
import { Link, useParams, useNavigate, useLocation } from "react-router-dom";
import {
  User,
  CreditCard,
  Calendar,
  FileText,
  Clock,
  ChevronRight,
  XCircle,
  AlertTriangle,
  Send,
  Trash2,
  QrCode,
  Bot,
  ChevronDown,
  ChevronUp,
  ArrowUp,
  ArrowDown,
  RefreshCcw,
} from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { QRCodeSVG } from "qrcode.react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import CalendarPreview from "@/components/CalendarPreview";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { format, differenceInDays } from "date-fns";
import { fr } from "date-fns/locale";
import { api, getDocumentUrl } from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";
import { useReservations } from "@/contexts/ReservationsContext";
import { useSeances } from "@/contexts/SeancesContext";
import { useReports } from "@/contexts/ReportsContext";
import { useNotifications } from "@/contexts/NotificationsContext";
import { useInscriptions } from "@/contexts/InscriptionsContext";
import { useTarifs } from "@/contexts/TarifsContext";
import { useAbonnements } from "@/contexts/AbonnementsContext";
import { useToast } from "@/hooks/use-toast";
import { typesReportConfig, statutReportConfig, type TypeReport } from "@/lib/reports";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";

const VALID_TABS = ["profil", "abonnement", "coach-ia", "reservations", "documents", "signalements"] as const;
type TabValue = (typeof VALID_TABS)[number];
const EXPIRED_ALLOWED_TABS: TabValue[] = ["profil", "abonnement"];
const CIN_REGEX = /^(044|099|144|188)\d{5}$/;
const TELEPHONE_REGEX = /^[9524]\d{7}$/;

const normalizeTelephoneTn = (value: string) => {
  let digits = String(value ?? "").replace(/\D/g, "");
  // Accept +216XXXXXXXX or 216XXXXXXXX and convert to local 8-digit number.
  if (digits.length === 11 && digits.startsWith("216")) {
    digits = digits.slice(3);
  }
  return digits;
};

type CoachIaQuota = {
  limit: number;
  used: number;
  remaining: number;
  windowHours: number;
};

const UserPage = () => {
  const { tab: tabParam } = useParams<{ tab?: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const currentTab: TabValue = (tabParam && VALID_TABS.includes(tabParam as TabValue)) ? (tabParam as TabValue) : "profil";

  useEffect(() => {
    if (tabParam === "coach-ia") {
      navigate("/espace-membre/profil", { replace: true });
    }
  }, [tabParam, navigate]);

  const { user, updateProfile } = useAuth();
  const { getReservationsMembre, annulerReservationApi, refetch: refetchReservations } = useReservations();
  const { refetch: refetchSeances } = useSeances();
  const { getReportsAuteur, ajouterReport, supprimerReportApi, refetch: refetchReports } = useReports();
  const { markAsConsulted } = useNotifications();
  const { ajouterInscription, myDocumentsInscription, refetchDocumentsMembre } = useInscriptions();
  const { plans } = useTarifs();
  const { getAbonnementMembre, ajouterAbonnement } = useAbonnements();
  const { inscriptions } = useInscriptions();
  const { toast } = useToast();

  // Abonnement du membre : chargé depuis l'API (pour les membres) ou depuis le contexte (admin)
  const [abonnementMembreApi, setAbonnementMembreApi] = useState<{
    type: string;
    dateDebut: string;
    dateFin: string;
    prix: number;
    statut: string;
    gelDebut?: string | null;
    gelFin?: string | null;
    id: string;
  } | null>(null);
  const fetchAbonnementMembre = useCallback(() => {
    if (!user?.id || user.role !== "membre") {
      setAbonnementMembreApi(null);
      return Promise.resolve();
    }
    return api
      .get<{ success: boolean; abonnement: Record<string, unknown> | null }>(`/api/abonnements/user/${user.id}`)
      .then((data) => {
        if (!data.success) {
          setAbonnementMembreApi(null);
          return;
        }
        const a = data.abonnement;
        if (!a) {
          setAbonnementMembreApi(null);
          return;
        }
        const typeRaw = String(a.type ?? a.tarif_name ?? "mensuel").toLowerCase();
        const typeDisplay =
          typeRaw === "trimestriel"
            ? "Trimestriel"
            : typeRaw === "annuel"
              ? "Annuel"
              : "Mensuel";
        setAbonnementMembreApi({
          id: String(a.id),
          type: typeDisplay,
          dateDebut: String(a.date_debut ?? "").slice(0, 10),
          dateFin: String(a.date_fin ?? "").slice(0, 10),
          prix: Number(a.tarif_price ?? a.prix ?? 0),
          statut: (a.statut as string) ?? "actif",
          gelDebut: a.gel_debut ? String(a.gel_debut).slice(0, 10) : null,
          gelFin: a.gel_fin ? String(a.gel_fin).slice(0, 10) : null,
        });
      })
      .catch(() => setAbonnementMembreApi(null));
  }, [user?.id, user?.role]);

  useEffect(() => {
    fetchAbonnementMembre();
  }, [fetchAbonnementMembre]);

  useEffect(() => {
    if (user?.id && user?.role === "membre") {
      refetchReservations();
    }
  }, [user?.id, user?.role, refetchReservations]);

  const abonnementMembre = abonnementMembreApi ?? (user ? getAbonnementMembre(user.id) : undefined);
  const isAbonnementExpire = abonnementMembre?.statut === "expire";
  const hasCoachIaPlan = abonnementMembre?.type === "Trimestriel" || abonnementMembre?.type === "Annuel";
  const isCoachIaEligible = Boolean(hasCoachIaPlan && abonnementMembre?.statut === "actif");
  const isCoachIaTrimestriel = Boolean(isCoachIaEligible && abonnementMembre?.type === "Trimestriel");

  // Coach IA : profil (optionnel pour personnaliser les réponses), chat
  const [coachIaForm, setCoachIaForm] = useState({
    poids: "",
    taille: "",
    objectifs: "",
    problemesSante: "",
    sexe: "",
    age: "",
  });
  const [coachIaMessages, setCoachIaMessages] = useState<Array<{ role: "user" | "assistant"; content: string }>>([]);
  const [coachIaInput, setCoachIaInput] = useState("");
  const [coachIaChatLoading, setCoachIaChatLoading] = useState(false);
  const [coachIaProfilOpen, setCoachIaProfilOpen] = useState(false);
  const [coachIaQuota, setCoachIaQuota] = useState<CoachIaQuota | null>(null);
  const [coachIaQuotaLoading, setCoachIaQuotaLoading] = useState(false);
  const [coachIaHistoryLoaded, setCoachIaHistoryLoaded] = useState(false);
  const [coachIaHistoryLoading, setCoachIaHistoryLoading] = useState(false);
  const [coachIaFullMessageOpen, setCoachIaFullMessageOpen] = useState(false);
  const [coachIaFullMessage, setCoachIaFullMessage] = useState("");
  const coachIaScrollAreaRef = useRef<HTMLDivElement>(null);
  const coachIaScrollBottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    coachIaScrollBottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [coachIaMessages, coachIaChatLoading]);

  const scrollCoachChatTop = useCallback(() => {
    coachIaScrollAreaRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const scrollCoachChatBottom = useCallback(() => {
    coachIaScrollAreaRef.current?.scrollTo({
      top: coachIaScrollAreaRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, []);

  const fetchCoachIaEligibility = useCallback(() => {
    if (!isCoachIaEligible) {
      setCoachIaQuota(null);
      return Promise.resolve();
    }

    setCoachIaQuotaLoading(true);
    return api
      .get<{ success: boolean; eligible: boolean; quota?: CoachIaQuota | null }>("/api/coach-ia/eligibilite")
      .then((res) => {
        if (res.success) {
          setCoachIaQuota(res.quota ?? null);
        }
      })
      .catch(() => {
        // Ignore quota fetch error and keep current value.
      })
      .finally(() => setCoachIaQuotaLoading(false));
  }, [isCoachIaEligible]);

  const fetchCoachIaHistory = useCallback((silent = true) => {
    if (!isCoachIaEligible) {
      setCoachIaMessages([]);
      setCoachIaHistoryLoaded(true);
      return Promise.resolve();
    }

    setCoachIaHistoryLoading(true);
    return api
      .get<{ success: boolean; messages?: Array<{ role: "user" | "assistant"; content: string }> }>("/api/coach-ia/history")
      .then((res) => {
        if (res.success && Array.isArray(res.messages)) {
          const normalizedMessages = res.messages
            .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
            .map((m) => ({ role: m.role, content: m.content }));

          setCoachIaMessages((prev) =>
            prev.length > normalizedMessages.length ? prev : normalizedMessages
          );
        }
      })
      .catch(() => {
        if (!silent) {
          toast({
            variant: "destructive",
            title: "Historique",
            description: "Impossible de charger l'historique du chat.",
          });
        }
      })
      .finally(() => {
        setCoachIaHistoryLoading(false);
        setCoachIaHistoryLoaded(true);
      });
  }, [isCoachIaEligible, toast]);

  const handleCoachIaSend = useCallback(() => {
    const text = coachIaInput.trim();
    if (!text || coachIaChatLoading) return;
    setCoachIaInput("");
    const newUserMsg = { role: "user" as const, content: text };
    setCoachIaMessages((prev) => [...prev, newUserMsg]);
    setCoachIaChatLoading(true);
    const messagesForApi = [...coachIaMessages, newUserMsg].map((m) => ({ role: m.role, content: m.content }));
    const profil =
      coachIaForm.poids || coachIaForm.taille || coachIaForm.objectifs || coachIaForm.problemesSante || coachIaForm.sexe || coachIaForm.age
        ? {
            poids: coachIaForm.poids ? Number(coachIaForm.poids) : undefined,
            taille: coachIaForm.taille ? Number(coachIaForm.taille) : undefined,
            objectifs: coachIaForm.objectifs.trim() || undefined,
            problemesSante: coachIaForm.problemesSante.trim() || undefined,
            sexe: coachIaForm.sexe || undefined,
            age: coachIaForm.age ? Number(coachIaForm.age) : undefined,
          }
        : undefined;
    api
      .post<{ success: boolean; reply?: string; message?: string; quota?: CoachIaQuota | null }>("/api/coach-ia/chat", { messages: messagesForApi, profil })
      .then((res) => {
        if (res.success && res.reply != null) {
          setCoachIaMessages((prev) => [...prev, { role: "assistant", content: res.reply! }]);
          if (res.quota !== undefined) {
            setCoachIaQuota(res.quota ?? null);
          } else if (isCoachIaTrimestriel) {
            void fetchCoachIaEligibility();
          }
        } else {
          toast({ variant: "destructive", title: "Erreur", description: res.message ?? "Impossible d'envoyer." });
        }
      })
      .catch((err: unknown) => {
        const e = err as { data?: { message?: string; quota?: CoachIaQuota }; message?: string };
        if (e?.data?.quota) {
          setCoachIaQuota(e.data.quota);
        }
        toast({
          variant: "destructive",
          title: "Erreur",
          description: e?.data?.message || e?.message || "Service indisponible.",
        });
      })
      .finally(() => setCoachIaChatLoading(false));
  }, [coachIaInput, coachIaMessages, coachIaForm, coachIaChatLoading, toast, isCoachIaTrimestriel, fetchCoachIaEligibility]);

  useEffect(() => {
    if (currentTab === "coach-ia" && isCoachIaEligible) {
      void fetchCoachIaEligibility();
    }
  }, [currentTab, isCoachIaEligible, fetchCoachIaEligibility]);

  useEffect(() => {
    if (currentTab === "coach-ia" && isCoachIaEligible) {
      void fetchCoachIaHistory();
    }
  }, [currentTab, isCoachIaEligible, fetchCoachIaHistory]);

  useEffect(() => {
    setCoachIaMessages([]);
    setCoachIaHistoryLoaded(false);
    setCoachIaHistoryLoading(false);
  }, [user?.id]);

  useEffect(() => {
    if (
      currentTab === "coach-ia" &&
      isCoachIaEligible &&
      coachIaHistoryLoaded &&
      !coachIaHistoryLoading &&
      coachIaMessages.length === 0
    ) {
      setCoachIaMessages([
        {
          role: "assistant",
          content: "Bonjour ! Je suis ton coach IA. Tu peux me poser des questions sur l'entraînement, la nutrition, les compléments ou me demander un programme personnalisé. Optionnel : remplis ton profil (poids, objectifs, santé) pour des conseils adaptés. À toi !",
        },
      ]);
    }
  }, [currentTab, isCoachIaEligible, coachIaHistoryLoaded, coachIaHistoryLoading, coachIaMessages.length]);

  // Documents du membre : priorité à myDocumentsInscription (avec chemins), sinon fallback inscriptions
  const inscriptionPourDocs = myDocumentsInscription ?? inscriptions.find((i) => i.email === user?.email && i.statut === "valide");
  const documentsMembre: Array<{ nom: string; statut: string; date: string; path?: string | null; isImage?: boolean }> = user && inscriptionPourDocs
    ? (() => {
        const docs: Array<{ nom: string; statut: string; date: string; path?: string | null; isImage?: boolean }> = [];
        const isImage = (p: string) => /\.(jpe?g|png|gif|webp)$/i.test(p);
        if (inscriptionPourDocs.certificatMedical) {
          docs.push({
            nom: "Certificat médical",
            statut: "validé",
            date: inscriptionPourDocs.dateSoumission,
            path: inscriptionPourDocs.certificatMedicalPath ?? undefined,
            isImage: inscriptionPourDocs.certificatMedicalPath ? isImage(inscriptionPourDocs.certificatMedicalPath) : undefined,
          });
        }
        if (inscriptionPourDocs.assurance) {
          docs.push({
            nom: "Assurance",
            statut: "validé",
            date: inscriptionPourDocs.dateSoumission,
            path: inscriptionPourDocs.assurancePath ?? undefined,
            isImage: inscriptionPourDocs.assurancePath ? isImage(inscriptionPourDocs.assurancePath) : undefined,
          });
        }
        if (inscriptionPourDocs.photo) {
          docs.push({
            nom: "Photo d'identité",
            statut: "validé",
            date: inscriptionPourDocs.dateSoumission,
            path: inscriptionPourDocs.photoPath ?? undefined,
            isImage: true,
          });
        }
        return docs;
      })()
    : [];
  
  const [reportDialogOpen, setReportDialogOpen] = useState(false);
  const [nouveauReport, setNouveauReport] = useState({
    type: "" as TypeReport | "",
    titre: "",
    description: "",
  });
  
  // Badge QR
  const [badgeModalOpen, setBadgeModalOpen] = useState(false);
  const [badgePayload, setBadgePayload] = useState<{ userId: string; numeroMembre: string; nom?: string; prenom?: string } | null>(null);
  const [badgeLoading, setBadgeLoading] = useState(false);
  const [badgeError, setBadgeError] = useState<string | null>(null);

  const openBadgeModal = useCallback(() => {
    setBadgeModalOpen(true);
    setBadgeError(null);
    setBadgePayload(null);
    setBadgeLoading(true);
    api
      .get<{ success: boolean; payload?: { userId: string; numeroMembre: string; nom?: string; prenom?: string } }>("/api/users/me/badge-payload")
      .then((data) => {
        if (data.success && data.payload) setBadgePayload(data.payload);
        else setBadgeError("Impossible de charger le badge.");
      })
      .catch(() => setBadgeError("Erreur de chargement."))
      .finally(() => setBadgeLoading(false));
  }, []);

  // États pour la modification de profil
  const [editProfilDialogOpen, setEditProfilDialogOpen] = useState(false);
  const [profilModifie, setProfilModifie] = useState({
    nom: user?.nom || "",
    prenom: user?.prenom || "",
    email: user?.email || "",
    telephone: user?.telephone || "",
    cin: user?.cin || "",
  });
  const [profilePhotoFile, setProfilePhotoFile] = useState<File | null>(null);
  const [profilePhotoPreview, setProfilePhotoPreview] = useState<string | null>(null);
  const [profilePhotoRemoved, setProfilePhotoRemoved] = useState(false);
  const profilePhotoInputRef = useRef<HTMLInputElement>(null);
  
  // États pour le changement d'abonnement
  const [abonnementDialogOpen, setAbonnementDialogOpen] = useState(false);
  const [abonnementSelectionne, setAbonnementSelectionne] = useState<string>("");
  const [paiementDialogOpen, setPaiementDialogOpen] = useState(false);
  const [methodePaiementRenouvellement, setMethodePaiementRenouvellement] = useState<"paymee" | "especes">("paymee");
  const [planEnCoursPaiement, setPlanEnCoursPaiement] = useState<{ name: string; price: string } | null>(null);
  const [isRenewalSubmitting, setIsRenewalSubmitting] = useState(false);
  
  // Mettre à jour le profil modifié quand l'utilisateur change
  useEffect(() => {
    if (user) {
      setProfilModifie({
        nom: user.nom || "",
        prenom: user.prenom || "",
        email: user.email || "",
        telephone: user.telephone || "",
        cin: user.cin || "",
      });
    }
  }, [user]);

  const reservationsMembre = user ? getReservationsMembre(user.id) : [];
  const reservationsTriees = [...reservationsMembre].sort((a, b) => {
    const dateCompare = a.dateSeance.localeCompare(b.dateSeance);
    if (dateCompare !== 0) return dateCompare;
    return a.heureDebut.localeCompare(b.heureDebut);
  });

  const formatDate = (dateStr: string) =>
    format(new Date(dateStr), "d MMMM yyyy", { locale: fr });

  const handleAnnulerReservation = async (reservationId: string) => {
    const reservation = reservationsMembre.find((r) => r.id === reservationId);
    if (!reservation) return;

    const result = await annulerReservationApi(reservationId);
    if (result.success) {
      await refetchSeances();
      toast({
        title: "Réservation annulée",
        description: "Votre réservation a été annulée avec succès.",
      });
    } else {
      toast({
        variant: "destructive",
        title: "Erreur",
        description: result.message ?? "Impossible d'annuler la réservation.",
      });
    }
  };

  useEffect(() => {
    if (location.pathname === "/espace-membre") navigate("/espace-membre/profil", { replace: true });
  }, [location.pathname, navigate]);

  useEffect(() => {
    if (!isAbonnementExpire) return;
    if (!EXPIRED_ALLOWED_TABS.includes(currentTab)) {
      navigate("/espace-membre/abonnement", { replace: true });
    }
  }, [isAbonnementExpire, currentTab, navigate]);

  useEffect(() => {
    if (currentTab === "signalements") refetchReports();
  }, [currentTab, refetchReports]);

  useEffect(() => {
    if (currentTab === "signalements" && user) {
      const mesReports = getReportsAuteur(user.id);
      const avecReponse = mesReports.filter((r) => r.reponseAdmin);
      if (avecReponse.length > 0) markAsConsulted("reponses-signalements", avecReponse.length);
    }
  }, [currentTab, user, getReportsAuteur, markAsConsulted]);

  useEffect(() => {
    if (currentTab === "documents") refetchDocumentsMembre();
  }, [currentTab, refetchDocumentsMembre]);

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="pt-24 pb-20">
        <div className="container mx-auto px-4 lg:px-8">
          {/* En-tête Espace Membre (contenu principal) */}
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6 mb-8">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-full bg-primary/20 flex items-center justify-center font-display text-2xl font-bold text-primary overflow-hidden">
                {user?.profile_photo_path ? (
                  <img
                    src={getDocumentUrl(user.profile_photo_path)}
                    alt="Profile"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <>
                    {user?.prenom?.charAt(0)}{user?.nom?.charAt(0)}
                  </>
                )}
              </div>
              <div>
                <p className="text-primary uppercase tracking-widest text-sm font-semibold">
                  Espace Membre
                </p>
                <h1 className="font-display text-4xl md:text-5xl font-bold">
                  Bonjour, <span className="text-gradient-gold">{user?.prenom}</span>
                </h1>
                <p className="text-muted-foreground mt-1">
                  Suivez votre cycle de vie de l'inscription au renouvellement.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {!isAbonnementExpire && (
                <>
                  <Button
                    variant="outline"
                    className="gap-2"
                    onClick={() => window.dispatchEvent(new Event("coach-ia:open"))}
                    disabled={!isCoachIaEligible}
                  >
                    <Bot className="w-5 h-5" />
                    {isCoachIaEligible ? "Coach IA" : "Coach IA indisponible"}
                  </Button>
                  <Button variant="outline" className="gap-2" onClick={openBadgeModal}>
                    <QrCode className="w-5 h-5" />
                    Mon badge
                  </Button>
                </>
              )}
            </div>
          </div>

          {/* Contenu de l'onglet (la nav est dans la barre principale en haut) */}
          <div className="glass-card p-6">
            <Tabs
              value={currentTab}
              className="w-full"
              onValueChange={(value) => {
                if (isAbonnementExpire && !EXPIRED_ALLOWED_TABS.includes(value as TabValue)) {
                  navigate("/espace-membre/abonnement");
                  return;
                }
                if (value === "signalements") refetchReports();
                navigate(`/espace-membre/${value}`);
              }}
            >
              <TabsContent value="profil">
                <h2 className="font-display text-xl font-bold mb-4">Données personnelles</h2>
                <p className="text-muted-foreground mb-6">
                  Vos informations de contact et d'identité.
                </p>
                <div className="grid md:grid-cols-2 gap-6">
                  <Card className="bg-secondary/30 border-border">
                    <CardHeader>
                      <CardTitle className="text-base">Identité</CardTitle>
                      <CardDescription>Informations personnelles</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      {user?.profile_photo_path && (
                        <div className="flex justify-center">
                          <img
                            src={getDocumentUrl(user.profile_photo_path)}
                            alt="Photo de profil"
                            className="w-24 h-24 rounded-full object-cover border-2 border-primary/30"
                          />
                        </div>
                      )}
                      <p><span className="text-muted-foreground">Nom:</span> {user?.nom} {user?.prenom}</p>
                      <p><span className="text-muted-foreground">Email:</span> {user?.email}</p>
                      <p><span className="text-muted-foreground">Téléphone:</span> {user?.telephone || "Non renseigné"}</p>
                      <p><span className="text-muted-foreground">CIN:</span> {user?.cin || "Non renseigné"}</p>
                      <p><span className="text-muted-foreground">Membre depuis:</span> {user && abonnementMembre ? formatDate(abonnementMembre.dateDebut) : user ? "Non renseigné" : "N/A"}</p>
                    </CardContent>
                  </Card>
                  <Card className="bg-secondary/30 border-border">
                    <CardHeader>
                      <CardTitle className="text-base">Cycle de vie</CardTitle>
                      <CardDescription>De l'inscription au renouvellement</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <p className="text-sm text-muted-foreground mb-4">
                        {user && abonnementMembre ? (
                          abonnementMembre.statut === "suspendu" ? (
                            <>Votre abonnement est actuellement en gel administré. Il reprendra automatiquement à la fin de la période de gel.</>
                          ) : (
                            <>Vous êtes membre depuis {formatDate(abonnementMembre.dateDebut)}. Votre abonnement actuel est actif jusqu'au {formatDate(abonnementMembre.dateFin)}.</>
                          )
                        ) : user ? (
                          "Vous n'avez pas encore d'abonnement actif."
                        ) : (
                          "Informations non disponibles"
                        )}
                      </p>
                      {user && abonnementMembre && (() => {
                        const debut = new Date(abonnementMembre.dateDebut);
                        const fin = new Date(abonnementMembre.dateFin);
                        const now = new Date();
                        debut.setHours(0, 0, 0, 0);
                        fin.setHours(0, 0, 0, 0);
                        now.setHours(0, 0, 0, 0);
                        const total = differenceInDays(fin, debut) || 1;
                        const ecoule = differenceInDays(now, debut);
                        const progressPct = Math.min(100, Math.max(0, (ecoule / total) * 100));
                        const joursRestants = differenceInDays(fin, now);
                        return (
                          <div className="mb-4">
                            <div className="flex justify-between text-xs text-muted-foreground mb-1.5">
                              <span>Progression de l'abonnement</span>
                              <span>{Math.round(progressPct)}% · {joursRestants > 0 ? `${joursRestants} j restants` : "Terminé"}</span>
                            </div>
                            <Progress value={progressPct} className="h-2.5" />
                          </div>
                        );
                      })()}
                      <Button 
                        variant="outline" 
                        size="sm"
                        onClick={() => {
                          setProfilModifie({
                            nom: user?.nom || "",
                            prenom: user?.prenom || "",
                            email: user?.email || "",
                            telephone: user?.telephone || "",
                            cin: user?.cin || "",
                          });
                          setEditProfilDialogOpen(true);
                        }}
                      >
                        Modifier mon profil
                      </Button>
                    </CardContent>
                  </Card>
                </div>
              </TabsContent>

              <TabsContent value="abonnement">
                <h2 className="font-display text-xl font-bold mb-4">Mon abonnement</h2>
                <p className="text-muted-foreground mb-6">
                  Détails de votre abonnement et dates de validité.
                </p>
                {abonnementMembre ? (
                  (() => {
                    const dateFin = abonnementMembre.dateFin;
                    const today = new Date();
                    today.setHours(0, 0, 0, 0);
                    const finDate = dateFin ? new Date(dateFin) : null;
                    if (finDate) finDate.setHours(0, 0, 0, 0);
                    const joursRestants = finDate ? differenceInDays(finDate, today) : null;
                    const resteLabel =
                      joursRestants === null
                        ? null
                        : joursRestants > 0
                          ? `Expire dans ${joursRestants} jour${joursRestants > 1 ? "s" : ""}`
                          : joursRestants === 0
                            ? "Expire aujourd'hui"
                            : `Expiré depuis ${-joursRestants} jour${-joursRestants > 1 ? "s" : ""}`;
                    return (
                      <Card className="bg-secondary/30 border-border max-w-xl">
                        <CardHeader>
                          <div className="flex items-center justify-between">
                            <CardTitle>Type d'abonnement : {abonnementMembre.type}</CardTitle>
                            <Badge className="bg-green-500/20 text-green-500 border-green-500/30">
                              {abonnementMembre.statut === "actif"
                                ? "Actif"
                                : abonnementMembre.statut === "expire"
                                  ? "Expiré"
                                  : abonnementMembre.statut === "suspendu"
                                    ? "En gel"
                                    : "À renouveler"}
                            </Badge>
                          </div>
                          <CardDescription>
                            {resteLabel ?? "Dates de validité ci-dessous."}
                          </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                          {(() => {
                            const debutAb = new Date(abonnementMembre.dateDebut);
                            const finAb = new Date(abonnementMembre.dateFin);
                            const todayAb = new Date();
                            debutAb.setHours(0, 0, 0, 0);
                            finAb.setHours(0, 0, 0, 0);
                            todayAb.setHours(0, 0, 0, 0);
                            const totalJours = differenceInDays(finAb, debutAb) || 1;
                            const ecouleJours = differenceInDays(todayAb, debutAb);
                            const progressAb = Math.min(100, Math.max(0, (ecouleJours / totalJours) * 100));
                            return (
                              <div className="space-y-1.5">
                                <div className="flex justify-between text-sm">
                                  <span className="text-muted-foreground">Progression de l'abonnement</span>
                                  <span className="font-medium">{Math.round(progressAb)}%</span>
                                </div>
                                <Progress value={progressAb} className="h-3" />
                              </div>
                            );
                          })()}
                          {resteLabel && (
                            <div className="flex justify-between items-center rounded-lg bg-muted/50 px-4 py-3">
                              <span className="text-muted-foreground font-medium">Temps restant</span>
                              <span className={joursRestants !== null && joursRestants <= 7 ? "text-amber-500 font-semibold" : "font-semibold"}>
                                {resteLabel}
                              </span>
                            </div>
                          )}
                          {abonnementMembre.statut === "suspendu" && (
                            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm">
                              <div className="flex items-start gap-2">
                                <AlertTriangle className="w-4 h-4 text-amber-500 mt-0.5" />
                                <div>
                                  <p className="font-medium text-amber-500">Abonnement en gel</p>
                                  <p className="text-muted-foreground">
                                    {abonnementMembre.gelDebut && abonnementMembre.gelFin
                                      ? `Gel programmé du ${formatDate(abonnementMembre.gelDebut)} au ${formatDate(abonnementMembre.gelFin)}.`
                                      : "Votre abonnement est temporairement suspendu par l'administration."}
                                  </p>
                                </div>
                              </div>
                            </div>
                          )}
                          {abonnementMembre.statut === "expire" && (
                            <div className="rounded-lg border border-red-500/35 bg-red-500/10 px-4 py-3 text-sm">
                              <div className="flex items-start justify-between gap-3">
                                <div className="flex items-start gap-2">
                                  <AlertTriangle className="w-4 h-4 text-red-500 mt-0.5" />
                                  <div>
                                    <p className="font-medium text-red-500">Abonnement expiré</p>
                                    <p className="text-muted-foreground">
                                      Votre abonnement est expiré. Renouvelez maintenant pour reprendre l'accès.
                                    </p>
                                  </div>
                                </div>
                                <Button
                                  size="sm"
                                  onClick={() => {
                                    setAbonnementSelectionne(abonnementMembre.type);
                                    setAbonnementDialogOpen(true);
                                  }}
                                >
                                  Renouveler
                                </Button>
                              </div>
                            </div>
                          )}
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Prix</span>
                            <span className="font-semibold">{abonnementMembre.prix.toLocaleString("fr-TN")} DT</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Début</span>
                            <span>{formatDate(abonnementMembre.dateDebut)}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Fin</span>
                            <span>{formatDate(abonnementMembre.dateFin)}</span>
                          </div>
                          {"renouvellementAuto" in abonnementMembre && (
                            <div className="flex justify-between">
                              <span className="text-muted-foreground">Renouvellement auto</span>
                              <span>{abonnementMembre.renouvellementAuto ? "Oui" : "Non"}</span>
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    );
                  })()
                ) : (
                  <Card className="bg-secondary/30 border-border max-w-xl">
                    <CardContent className="p-6 text-center">
                      <p className="text-muted-foreground mb-4">Vous n'avez pas encore d'abonnement actif.</p>
                      <Button 
                        variant="outline" 
                        onClick={() => setAbonnementDialogOpen(true)}
                      >
                        Choisir un forfait
                      </Button>
                    </CardContent>
                  </Card>
                )}
              </TabsContent>

              <TabsContent value="coach-ia">
                <h2 className="font-display text-xl font-bold mb-4">Coach IA</h2>
                <p className="text-muted-foreground mb-4">
                  Discute avec ton coach : entraînement, nutrition, programme, compléments. Réponses personnalisées si tu renseignes ton profil.
                </p>
                {isCoachIaEligible && (
                  <Card className="bg-secondary/30 border-border mb-4 max-w-5xl mx-auto">
                    <CardContent className="p-4 space-y-2">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2 text-sm text-muted-foreground">
                          <span className="w-7 h-7 rounded-full border border-primary/25 bg-primary/10 text-primary flex items-center justify-center">
                            <Bot className="w-3.5 h-3.5" />
                          </span>
                          <p className="font-medium">Quota prompts</p>
                        </div>
                        {isCoachIaTrimestriel ? (
                          <Badge variant={(coachIaQuota?.remaining ?? 10) <= 2 ? "destructive" : "secondary"}>
                            {coachIaQuotaLoading ? "..." : String(coachIaQuota?.remaining ?? 10)} / {coachIaQuota?.limit ?? 10}
                          </Badge>
                        ) : (
                          <Badge variant="secondary">Illimité</Badge>
                        )}
                      </div>

                      {isCoachIaTrimestriel ? (
                        <>
                          <Progress
                            value={Math.min(
                              100,
                              Math.max(0, ((coachIaQuota?.used ?? 0) / (coachIaQuota?.limit ?? 10)) * 100)
                            )}
                            className="h-2"
                          />
                          <p className="text-xs text-muted-foreground">
                            Trimestriel : 10 prompts / 24h.
                          </p>
                        </>
                      ) : (
                        <p className="text-xs text-muted-foreground">
                          Forfait Annuel : prompts sans limite journalière.
                        </p>
                      )}
                    </CardContent>
                  </Card>
                )}
                {!isCoachIaEligible ? (
                  <Card className="bg-secondary/30 border-border max-w-xl">
                    <CardContent className="p-6 text-center">
                      <p className="text-muted-foreground mb-2">
                        Le Coach IA est réservé aux abonnements <strong>Trimestriel</strong> et <strong>Annuel</strong>.
                      </p>
                      <p className="text-sm text-muted-foreground">
                        Passez à l&apos;un de ces forfaits depuis l&apos;onglet Abonnement pour y accéder.
                      </p>
                    </CardContent>
                  </Card>
                ) : (
                  <div className="flex flex-col gap-4 max-w-5xl mx-auto w-full">
                    <Collapsible open={coachIaProfilOpen} onOpenChange={setCoachIaProfilOpen}>
                      <Card className="bg-secondary/30 border-border">
                        <CollapsibleTrigger asChild>
                          <button type="button" className="w-full flex items-center justify-between p-4 text-left hover:bg-muted/50 rounded-t-lg transition-colors">
                            <span className="font-medium flex items-center gap-2">
                              <User className="w-4 h-4" />
                              Mon profil (optionnel — pour des conseils adaptés)
                            </span>
                            {coachIaProfilOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                          </button>
                        </CollapsibleTrigger>
                        <CollapsibleContent>
                          <CardContent className="grid gap-4 sm:grid-cols-2 pt-0">
                            <div className="space-y-2">
                              <Label htmlFor="coach-poids">Poids (kg)</Label>
                              <Input id="coach-poids" type="number" placeholder="ex. 70" value={coachIaForm.poids} onChange={(e) => setCoachIaForm((p) => ({ ...p, poids: e.target.value }))} />
                            </div>
                            <div className="space-y-2">
                              <Label htmlFor="coach-taille">Taille (cm)</Label>
                              <Input id="coach-taille" type="number" placeholder="ex. 175" value={coachIaForm.taille} onChange={(e) => setCoachIaForm((p) => ({ ...p, taille: e.target.value }))} />
                            </div>
                            <div className="space-y-2 sm:col-span-2">
                              <Label htmlFor="coach-objectifs">Objectifs</Label>
                              <Textarea id="coach-objectifs" placeholder="ex. Perte de poids, prise de masse..." value={coachIaForm.objectifs} onChange={(e) => setCoachIaForm((p) => ({ ...p, objectifs: e.target.value }))} rows={2} />
                            </div>
                            <div className="space-y-2 sm:col-span-2">
                              <Label htmlFor="coach-sante">Problèmes de santé ou précisions</Label>
                              <Textarea id="coach-sante" placeholder="ex. Dos fragile, hypertension, aucun..." value={coachIaForm.problemesSante} onChange={(e) => setCoachIaForm((p) => ({ ...p, problemesSante: e.target.value }))} rows={2} />
                            </div>
                            <div className="space-y-2">
                              <Label htmlFor="coach-sexe">Sexe</Label>
                              <Select value={coachIaForm.sexe || "none"} onValueChange={(v) => setCoachIaForm((p) => ({ ...p, sexe: v === "none" ? "" : v }))}>
                                <SelectTrigger id="coach-sexe"><SelectValue placeholder="—" /></SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="none">—</SelectItem>
                                  <SelectItem value="Homme">Homme</SelectItem>
                                  <SelectItem value="Femme">Femme</SelectItem>
                                  <SelectItem value="Autre">Autre</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                            <div className="space-y-2">
                              <Label htmlFor="coach-age">Âge</Label>
                              <Input id="coach-age" type="number" placeholder="ex. 30" value={coachIaForm.age} onChange={(e) => setCoachIaForm((p) => ({ ...p, age: e.target.value }))} />
                            </div>
                          </CardContent>
                        </CollapsibleContent>
                      </Card>
                    </Collapsible>

                    <Card className="border-primary/20 bg-gradient-to-b from-card to-secondary/10 shadow-lg shadow-black/10 flex flex-col rounded-2xl overflow-hidden">
                      <div className="px-3 sm:px-4 py-2.5 border-b border-border/70 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-medium text-muted-foreground">Conversation</p>
                          <Button
                            type="button"
                            size="icon"
                            variant="outline"
                            className="h-8 w-8 rounded-lg hover:bg-muted/70 transition-colors"
                            onClick={() => void fetchCoachIaHistory(false)}
                            disabled={coachIaHistoryLoading}
                            aria-label="Actualiser l'historique"
                            title="Actualiser"
                          >
                            <RefreshCcw className={`w-3.5 h-3.5 ${coachIaHistoryLoading ? "animate-spin" : ""}`} />
                          </Button>
                        </div>
                        <div className="flex items-center gap-2">
                          <Button type="button" size="icon" variant="outline" className="h-8 w-8 rounded-lg hover:bg-muted/70 transition-colors" onClick={scrollCoachChatTop} aria-label="Monter en haut du chat">
                            <ArrowUp className="w-4 h-4" />
                          </Button>
                          <Button type="button" size="icon" variant="outline" className="h-8 w-8 rounded-lg hover:bg-muted/70 transition-colors" onClick={scrollCoachChatBottom} aria-label="Descendre en bas du chat">
                            <ArrowDown className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>

                      <div ref={coachIaScrollAreaRef} className="flex-1 px-3 sm:px-4 py-3 h-[500px] sm:h-[560px] overflow-y-auto">
                        <div className="space-y-3 pr-1">
                          {coachIaMessages.map((msg, i) => (
                            <div key={i} className={`flex items-end gap-2 ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                              {msg.role === "assistant" && (
                                <div className="w-7 h-7 rounded-full bg-primary/15 text-primary flex items-center justify-center shrink-0 mb-0.5">
                                  <Bot className="w-3.5 h-3.5" />
                                </div>
                              )}
                              <div
                                className={`max-w-[82%] sm:max-w-[78%] rounded-2xl px-3.5 py-2.5 shadow-sm border ${
                                  msg.role === "user"
                                    ? "bg-primary text-primary-foreground border-primary/30 rounded-br-md"
                                    : "bg-muted/70 text-foreground border-border/70 rounded-bl-md"
                                }`}
                              >
                                {msg.role === "assistant" ? (
                                  <div className="min-w-0">
                                    <div className="text-sm leading-6 prose prose-sm dark:prose-invert max-w-none break-words prose-p:my-1.5 prose-headings:my-2 prose-headings:font-semibold prose-ul:my-1.5 prose-li:my-0.5 prose-strong:font-semibold prose-strong:text-foreground">
                                      <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>
                                    </div>
                                    {msg.content.length > 450 && (
                                      <div className="mt-2">
                                        <Button
                                          type="button"
                                          size="sm"
                                          variant="outline"
                                          onClick={() => {
                                            setCoachIaFullMessage(msg.content);
                                            setCoachIaFullMessageOpen(true);
                                          }}
                                        >
                                          Lire tout
                                        </Button>
                                      </div>
                                    )}
                                  </div>
                                ) : (
                                  <div className="whitespace-pre-wrap text-sm leading-6 break-words">{msg.content}</div>
                                )}
                              </div>
                              {msg.role === "user" && (
                                <div className="w-7 h-7 rounded-full bg-primary/20 text-primary-foreground/90 border border-primary/30 flex items-center justify-center shrink-0 mb-0.5">
                                  <User className="w-3.5 h-3.5" />
                                </div>
                              )}
                            </div>
                          ))}
                          {coachIaChatLoading && (
                            <div className="flex justify-start">
                              <div className="w-7 h-7 rounded-full bg-primary/15 text-primary flex items-center justify-center shrink-0 mb-0.5 mr-2">
                                <Bot className="w-3.5 h-3.5" />
                              </div>
                              <div className="flex items-center gap-1.5 rounded-2xl rounded-bl-md px-3 py-2 bg-muted/70 border border-border/70 text-muted-foreground shadow-sm">
                                <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/80 animate-bounce" />
                                <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/80 animate-bounce" style={{ animationDelay: "0.15s" }} />
                                <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/80 animate-bounce" style={{ animationDelay: "0.3s" }} />
                              </div>
                            </div>
                          )}
                          <div ref={coachIaScrollBottomRef} />
                        </div>
                      </div>

                      <div className="p-3 sm:p-4 border-t border-border/70 bg-card/90 backdrop-blur-sm flex items-end gap-2">
                        <Input
                          placeholder="Écris ton message..."
                          value={coachIaInput}
                          onChange={(e) => setCoachIaInput(e.target.value)}
                          onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && (e.preventDefault(), handleCoachIaSend())}
                          disabled={coachIaChatLoading}
                          className="flex-1 h-10 rounded-xl border-border/80 bg-background/70 focus-visible:ring-1 focus-visible:ring-primary/40"
                        />
                        <Button
                          onClick={handleCoachIaSend}
                          disabled={!coachIaInput.trim() || coachIaChatLoading}
                          size="icon"
                          className="shrink-0 h-10 w-10 rounded-xl shadow-sm hover:shadow-md transition-all"
                        >
                          <Send className="w-4 h-4" />
                        </Button>
                      </div>
                    </Card>

                    <Dialog open={coachIaFullMessageOpen} onOpenChange={setCoachIaFullMessageOpen}>
                      <DialogContent className="max-w-4xl">
                        <DialogHeader>
                          <DialogTitle>Programme complet du Coach IA</DialogTitle>
                          <DialogDescription>
                            Lecture agrandie pour voir toute la réponse sans coupure.
                          </DialogDescription>
                        </DialogHeader>
                        <div className="max-h-[70vh] overflow-y-auto pr-2">
                          <div className="text-sm leading-6 prose prose-sm dark:prose-invert max-w-none break-words prose-p:my-1.5 prose-headings:my-2 prose-headings:font-semibold prose-ul:my-1.5 prose-li:my-0.5 prose-strong:font-semibold prose-strong:text-foreground">
                            <ReactMarkdown remarkPlugins={[remarkGfm]}>{coachIaFullMessage}</ReactMarkdown>
                          </div>
                        </div>
                      </DialogContent>
                    </Dialog>
                  </div>
                )}
              </TabsContent>

              <TabsContent value="reservations">
                <h2 className="font-display text-xl font-bold mb-4">Mes réservations</h2>
                <p className="text-muted-foreground mb-6">
                  Consultez et gérez vos réservations de séances. Vous pouvez annuler une réservation jusqu'à 24h avant la séance.
                </p>
                <div className="mb-6">
                  <CalendarPreview embedded />
                </div>
                {reservationsTriees.length === 0 ? (
                  <div className="text-center py-12 text-muted-foreground">
                    <Calendar className="w-12 h-12 mx-auto mb-4 opacity-50" />
                    <p className="font-medium text-lg">Aucune réservation</p>
                    <p className="text-sm mt-2">Vous n'avez pas encore réservé de séance.</p>
                  </div>
                ) : (
                  <>
                    <div className="space-y-4">
                      {reservationsTriees.map((reservation) => {
                        const dateSeance = new Date(reservation.dateSeance);
                        const maintenant = new Date();
                        const peutAnnuler = dateSeance.getTime() - maintenant.getTime() > 24 * 60 * 60 * 1000; // 24h avant

                        return (
                          <Card key={reservation.id} className="bg-secondary/30 border-border">
                            <CardContent className="flex items-center justify-between p-4">
                              <div className="flex items-center gap-4 flex-1">
                                <div className="w-12 h-12 rounded-lg bg-primary/20 flex items-center justify-center">
                                  <Clock className="w-6 h-6 text-primary" />
                                </div>
                                <div className="flex-1">
                                  <p className="font-semibold">{reservation.activite}</p>
                                  <p className="text-sm text-muted-foreground">
                                    {formatDate(reservation.dateSeance)} de {reservation.heureDebut} à {reservation.heureFin}
                                  </p>
                                  <p className="text-xs text-muted-foreground mt-1">
                                    {reservation.coach} • {reservation.salle}
                                  </p>
                                </div>
                                {peutAnnuler ? (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    className="text-destructive hover:text-destructive"
                                    onClick={() => handleAnnulerReservation(reservation.id)}
                                  >
                                    <XCircle className="w-4 h-4 mr-2" />
                                    Annuler
                                  </Button>
                                ) : (
                                  <Badge variant="secondary" className="text-xs">
                                    Non annulable
                                  </Badge>
                                )}
                              </div>
                            </CardContent>
                          </Card>
                        );
                      })}
                    </div>
                  </>
                )}
              </TabsContent>

              <TabsContent value="documents">
                <h2 className="font-display text-xl font-bold mb-4">Mes documents</h2>
                <p className="text-muted-foreground mb-6">
                  Certificat médical, assurance et pièces d'identité déposés lors de votre inscription.
                </p>
                <div className="space-y-4">
                  {documentsMembre.length > 0 ? (
                    documentsMembre.map((doc) => {
                      const docUrl = doc.path ? getDocumentUrl(doc.path) : null;
                      return (
                        <Card key={doc.nom} className="bg-secondary/30 border-border overflow-hidden">
                          <CardContent className="p-4">
                            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                              <div className="flex items-center gap-4 flex-1">
                                {doc.isImage && docUrl ? (
                                  <a href={docUrl} target="_blank" rel="noopener noreferrer" className="shrink-0 block rounded-lg overflow-hidden border border-border bg-muted w-20 h-20">
                                    <img src={docUrl} alt={doc.nom} className="w-full h-full object-cover" />
                                  </a>
                                ) : (
                                  <div className="w-12 h-12 rounded-lg bg-primary/20 flex items-center justify-center shrink-0">
                                    <FileText className="w-6 h-6 text-primary" />
                                  </div>
                                )}
                                <div>
                                  <p className="font-semibold">{doc.nom}</p>
                                  <p className="text-sm text-muted-foreground">
                                    Validé le {formatDate(doc.date)}
                                  </p>
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                <Badge className="bg-green-500/20 text-green-500 border-green-500/30">
                                  {doc.statut}
                                </Badge>
                                {docUrl && (
                                  <Button variant="outline" size="sm" asChild>
                                    <a href={docUrl} target="_blank" rel="noopener noreferrer">
                                      {doc.isImage ? "Voir" : "Télécharger"}
                                    </a>
                                  </Button>
                                )}
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      );
                    })
                  ) : (
                    <Card className="bg-secondary/30 border-border">
                      <CardContent className="p-6 text-center">
                        <p className="text-muted-foreground">Aucun document disponible.</p>
                        <p className="text-sm text-muted-foreground mt-2">Les documents déposés lors de l'inscription apparaîtront ici après validation par l'administrateur.</p>
                      </CardContent>
                    </Card>
                  )}
                </div>
                <p className="text-sm text-muted-foreground mt-6">
                  Pour mettre à jour vos documents, contactez l'accueil.
                </p>
              </TabsContent>

              <TabsContent value="signalements">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h2 className="font-display text-xl font-bold">Mes signalements</h2>
                    <p className="text-muted-foreground text-sm mt-1">
                      Signalez un problème à l'administrateur.
                    </p>
                  </div>
                  <Button onClick={() => setReportDialogOpen(true)}>
                    <Send className="w-4 h-4 mr-2" />
                    Nouveau signalement
                  </Button>
                </div>
                {user && (() => {
                  const mesReports = getReportsAuteur(user.id);
                  return mesReports.length === 0 ? (
                    <div className="text-center py-12 text-muted-foreground">
                      <AlertTriangle className="w-12 h-12 mx-auto mb-4 opacity-50" />
                      <p className="font-medium text-lg">Aucun signalement</p>
                      <p className="text-sm mt-2">Vous n'avez pas encore envoyé de signalement.</p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {mesReports.map((report) => (
                        <Card key={report.id} className="bg-secondary/30 border-border">
                          <CardContent className="p-4">
                            <div className="flex items-start justify-between gap-4">
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 mb-2">
                                  <p className="font-semibold">{report.titre}</p>
                                  <Badge
                                    variant="outline"
                                    className={statutReportConfig[report.statut].className}
                                  >
                                    {statutReportConfig[report.statut].label}
                                  </Badge>
                                </div>
                                <p className="text-sm text-muted-foreground mb-1">
                                  Type: {typesReportConfig[report.type].label}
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
                                      Réponse de l'admin:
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
                              <Button
                                size="sm"
                                variant="ghost"
                                className="text-destructive hover:text-destructive hover:bg-destructive/10 shrink-0"
                                onClick={async () => {
                                  if (!window.confirm("Supprimer ce signalement ? Cette action est irréversible.")) return;
                                  const result = await supprimerReportApi(report.id);
                                  if (result.success) {
                                    toast({ title: "Signalement supprimé", description: "Votre signalement a été supprimé." });
                                  } else {
                                    toast({ title: "Erreur", description: result.message ?? "Impossible de supprimer.", variant: "destructive" });
                                  }
                                }}
                                title="Supprimer le signalement"
                              >
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            </div>
                          </CardContent>
                        </Card>
                      ))}
                    </div>
                  );
                })()}
              </TabsContent>
            </Tabs>
          </div>
        </div>
      </main>
      <Footer />

      {/* Dialog: Nouveau Signalement */}
      <Dialog open={reportDialogOpen} onOpenChange={setReportDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nouveau signalement</DialogTitle>
            <DialogDescription>
              Décrivez le problème que vous rencontrez. L'administrateur vous répondra rapidement.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="type">Type de problème</Label>
              <Select
                value={nouveauReport.type}
                onValueChange={(value) =>
                  setNouveauReport((prev) => ({ ...prev, type: value as TypeReport }))
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Sélectionnez un type" />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(typesReportConfig).map(([key, config]) => (
                    <SelectItem key={key} value={key}>
                      {config.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="titre">Titre</Label>
              <Input
                id="titre"
                placeholder="Résumé du problème"
                value={nouveauReport.titre}
                onChange={(e) =>
                  setNouveauReport((prev) => ({ ...prev, titre: e.target.value }))
                }
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="description">Description</Label>
              <Textarea
                id="description"
                placeholder="Décrivez le problème en détail..."
                value={nouveauReport.description}
                onChange={(e) =>
                  setNouveauReport((prev) => ({ ...prev, description: e.target.value }))
                }
                rows={5}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReportDialogOpen(false)}>
              Annuler
            </Button>
            <Button
              onClick={async () => {
                if (!user || !nouveauReport.type || !nouveauReport.titre || !nouveauReport.description) {
                  toast({
                    variant: "destructive",
                    title: "Champs manquants",
                    description: "Veuillez remplir tous les champs.",
                  });
                  return;
                }
                const result = await ajouterReport({
                  auteurId: user.id,
                  auteurNom: `${user.prenom} ${user.nom}`,
                  auteurEmail: user.email ?? "",
                  auteurRole: "membre",
                  type: nouveauReport.type,
                  titre: nouveauReport.titre,
                  description: nouveauReport.description,
                });
                if (result.success) {
                  toast({
                    title: "Signalement envoyé",
                    description: "Votre signalement a été envoyé à l'administrateur.",
                  });
                  setNouveauReport({ type: "" as TypeReport | "", titre: "", description: "" });
                  setReportDialogOpen(false);
                } else {
                  toast({
                    variant: "destructive",
                    title: "Erreur",
                    description: result.message ?? "Impossible d'envoyer le signalement.",
                  });
                }
              }}
            >
              <Send className="w-4 h-4 mr-2" />
              Envoyer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog: Modifier le profil */}
      <Dialog open={editProfilDialogOpen} onOpenChange={setEditProfilDialogOpen}>
        <DialogContent className="max-h-screen overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Modifier mon profil</DialogTitle>
            <DialogDescription>
              Mettez à jour vos informations personnelles.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {/* Photo de profil */}
            <div className="space-y-3 p-4 rounded-lg bg-secondary/30 border border-border">
              <Label className="text-base font-semibold">Photo de profil</Label>
              <div className="flex flex-col items-center gap-4">
                {profilePhotoPreview ? (
                  <img
                    src={profilePhotoPreview}
                    alt="Aperçu photo de profil"
                    className="w-24 h-24 rounded-full object-cover border-2 border-primary/30"
                  />
                ) : user?.profile_photo_path ? (
                  <img
                    src={getDocumentUrl(user.profile_photo_path)}
                    alt="Photo de profil actuelle"
                    className="w-24 h-24 rounded-full object-cover border-2 border-primary/30"
                  />
                ) : (
                  <div className="w-24 h-24 rounded-full bg-muted border-2 border-dashed border-border flex items-center justify-center">
                    <span className="text-muted-foreground text-sm">Pas de photo</span>
                  </div>
                )}
                <input
                  ref={profilePhotoInputRef}
                  id="profile-photo-change"
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      setProfilePhotoFile(file);
                      setProfilePhotoRemoved(false);
                      const reader = new FileReader();
                      reader.onload = (evt) => {
                        setProfilePhotoPreview(typeof evt.target?.result === 'string' ? evt.target.result : null);
                      };
                      reader.readAsDataURL(file);
                    }
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => profilePhotoInputRef.current?.click()}
                >
                  Changer la photo
                </Button>
                {(profilePhotoPreview || user?.profile_photo_path) && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-destructive hover:text-destructive"
                    onClick={() => {
                      setProfilePhotoFile(null);
                      setProfilePhotoPreview(null);
                      setProfilePhotoRemoved(true);
                      if (profilePhotoInputRef.current) {
                        profilePhotoInputRef.current.value = "";
                      }
                    }}
                  >
                    Supprimer la photo
                  </Button>
                )}
              </div>
            </div>
            
            {/* Informations personnelles */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="nom">Nom</Label>
                <Input
                  id="nom"
                  value={profilModifie.nom}
                  onChange={(e) => setProfilModifie((prev) => ({ ...prev, nom: e.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="prenom">Prénom</Label>
                <Input
                  id="prenom"
                  value={profilModifie.prenom}
                  onChange={(e) => setProfilModifie((prev) => ({ ...prev, prenom: e.target.value }))}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                value={profilModifie.email}
                onChange={(e) => setProfilModifie((prev) => ({ ...prev, email: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="telephone">Téléphone</Label>
              <Input
                id="telephone"
                value={profilModifie.telephone}
                onChange={(e) => setProfilModifie((prev) => ({ ...prev, telephone: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="cin">CIN</Label>
              <Input
                id="cin"
                value={profilModifie.cin}
                disabled
              />
              <p className="text-xs text-muted-foreground">Le CIN est verrouille et ne peut pas etre modifie.</p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => {
              setEditProfilDialogOpen(false);
              setProfilePhotoFile(null);
              setProfilePhotoPreview(null);
              setProfilePhotoRemoved(false);
            }}>
              Annuler
            </Button>
            <Button
              onClick={async () => {
                if (!profilModifie.nom || !profilModifie.prenom || !profilModifie.email) {
                  toast({
                    variant: "destructive",
                    title: "Champs manquants",
                    description: "Veuillez remplir au moins le nom, prénom et email.",
                  });
                  return;
                }

                const normalizedCin = String(user?.cin ?? profilModifie.cin ?? "").replace(/\D/g, "");
                const normalizedTelephone = normalizeTelephoneTn(profilModifie.telephone ?? "");

                if (!TELEPHONE_REGEX.test(normalizedTelephone)) {
                  toast({
                    variant: "destructive",
                    title: "Téléphone invalide",
                    description: "Le téléphone doit contenir 8 chiffres et commencer par 9, 5, 2 ou 4.",
                  });
                  return;
                }

                if (!CIN_REGEX.test(normalizedCin)) {
                  toast({
                    variant: "destructive",
                    title: "CIN invalide",
                    description: "Le CIN doit contenir 8 chiffres et commencer par 099, 188, 144 ou 044.",
                  });
                  return;
                }

                try {
                  let profilePhotoPath: string | undefined;

                  // Uploader la photo de profil si elle a été changée
                  if (profilePhotoFile) {
                    const formData = new FormData();
                    formData.append("profile_photo", profilePhotoFile);
                    const uploadRes = await api.post<{ success: boolean; files?: Record<string, string> }>(
                      "/api/upload/inscription",
                      formData
                    );
                    if (uploadRes.success && uploadRes.files?.profile_photo) {
                      profilePhotoPath = uploadRes.files.profile_photo;
                    }
                  }

                  // Mettre à jour le profil via le contexte
                  const result = await updateProfile(user!.id, {
                    nom: profilModifie.nom,
                    prenom: profilModifie.prenom,
                    telephone: normalizedTelephone,
                    cin: normalizedCin,
                    profile_photo_path: profilePhotoRemoved ? null : profilePhotoPath,
                  });

                  if (result.success) {
                    toast({
                      title: "Profil modifié",
                      description: "Vos informations ont été mises à jour avec succès.",
                    });
                    setEditProfilDialogOpen(false);
                    setProfilePhotoFile(null);
                    setProfilePhotoPreview(null);
                    setProfilePhotoRemoved(false);
                  } else {
                    toast({
                      variant: "destructive",
                      title: "Erreur",
                      description: result.message ?? "Impossible de mettre à jour le profil.",
                    });
                  }
                } catch (error) {
                  toast({
                    variant: "destructive",
                    title: "Erreur",
                    description: "Impossible de mettre à jour le profil.",
                  });
                }
              }}
            >
              Enregistrer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog: Mon badge QR */}
      <Dialog open={badgeModalOpen} onOpenChange={setBadgeModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Mon badge membre</DialogTitle>
            <DialogDescription>
              Présentez ce QR code à l&apos;accueil pour enregistrer votre passage.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col items-center gap-4 py-4">
            {badgeLoading && (
              <p className="text-muted-foreground">Chargement du badge...</p>
            )}
            {badgeError && (
              <p className="text-destructive">{badgeError}</p>
            )}
            {!badgeLoading && badgePayload && (
              <>
                <div className="rounded-xl border border-border bg-white p-4">
                  <QRCodeSVG
                    value={JSON.stringify({ userId: badgePayload.userId })}
                    size={220}
                    level="M"
                    includeMargin
                  />
                </div>
                <p className="text-sm text-muted-foreground">
                  N° membre : <strong className="text-foreground">{badgePayload.numeroMembre}</strong>
                </p>
                <p className="text-sm text-muted-foreground">
                  {badgePayload.prenom} {badgePayload.nom}
                </p>
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Dialog: Changer d'abonnement */}
      <Dialog open={abonnementDialogOpen} onOpenChange={setAbonnementDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Renouveler ou changer d'abonnement</DialogTitle>
            <DialogDescription>
              Renouveler le même forfait : possible à tout moment. Changer de forfait : possible uniquement à l'expiration de l'abonnement en cours.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="abonnement">Choisir un forfait</Label>
              <Select
                value={abonnementSelectionne}
                onValueChange={setAbonnementSelectionne}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Sélectionnez un forfait" />
                </SelectTrigger>
                <SelectContent>
                  {plans.filter((p) => p.actif).map((plan) => (
                    <SelectItem key={plan.id} value={plan.name}>
                      {plan.name} - {plan.price} DT {plan.period}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {abonnementSelectionne && (() => {
              const planSelectionne = plans.find((p) => p.name === abonnementSelectionne);
              if (!planSelectionne) return null;
              return (
                <Card className="bg-secondary/30 border-border">
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between mb-2">
                      <p className="font-semibold">{planSelectionne.name}</p>
                      <p className="text-lg font-bold text-primary">
                        {planSelectionne.price} DT {planSelectionne.period}
                      </p>
                    </div>
                    <p className="text-sm text-muted-foreground mb-2">{planSelectionne.description}</p>
                    <ul className="text-sm space-y-1">
                      {planSelectionne.features.map((feature, idx) => (
                        <li key={idx} className="flex items-center gap-2">
                          <span className="text-green-500">✓</span>
                          {feature}
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>
              );
            })()}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAbonnementDialogOpen(false)}>
              Annuler
            </Button>
            <Button
              onClick={() => {
                if (!user || !abonnementSelectionne) {
                  toast({
                    variant: "destructive",
                    title: "Sélection requise",
                    description: "Veuillez sélectionner un forfait.",
                  });
                  return;
                }
                const planSelectionne = plans.find((p) => p.name === abonnementSelectionne);
                if (!planSelectionne) return;
                const estRenouvellement = abonnementMembre?.type === planSelectionne.name;
                const estChangement = abonnementMembre && !estRenouvellement;
                if (estChangement) {
                  const dateFinAb = abonnementMembre.dateFin ? new Date(abonnementMembre.dateFin) : null;
                  const aujourdhui = new Date();
                  aujourdhui.setHours(0, 0, 0, 0);
                  if (dateFinAb) dateFinAb.setHours(0, 0, 0, 0);
                  if (dateFinAb && dateFinAb > aujourdhui) {
                    toast({
                      variant: "destructive",
                      title: "Changement de forfait",
                      description: "Tu peux changer de forfait lorsque cet abonnement sera terminé (fin le " + formatDate(abonnementMembre.dateFin) + ").",
                    });
                    return;
                  }
                }
                setPlanEnCoursPaiement({ name: planSelectionne.name, price: planSelectionne.price });
                setMethodePaiementRenouvellement("paymee");
                setPaiementDialogOpen(true);
              }}
            >
              <Send className="w-4 h-4 mr-2" />
              Envoyer la demande
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog: Choix du mode de paiement (renouvellement) */}
      <Dialog
        open={paiementDialogOpen}
        onOpenChange={(open) => {
          setPaiementDialogOpen(open);
          if (!open) setPlanEnCoursPaiement(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Mode de paiement</DialogTitle>
            <DialogDescription>
              Choisissez Paymee ou Espèces. Votre demande de renouvellement sera envoyée à l'administration pour validation/refus.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 pt-2">
            <div className="flex justify-between items-center rounded-lg bg-muted/50 p-3">
              <span className="text-muted-foreground font-medium">Montant</span>
              <span className="font-display text-xl font-bold text-primary">
                {planEnCoursPaiement?.price ?? "0"} DT
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setMethodePaiementRenouvellement("paymee")}
                className={`rounded-lg border p-3 text-left transition-colors ${
                  methodePaiementRenouvellement === "paymee"
                    ? "border-primary bg-primary/10"
                    : "border-border bg-card/50 hover:bg-muted/50"
                }`}
              >
                <p className="font-medium">Paymee</p>
                <p className="text-xs text-muted-foreground mt-1">Paiement en ligne (sandbox).</p>
              </button>
              <button
                type="button"
                onClick={() => setMethodePaiementRenouvellement("especes")}
                className={`rounded-lg border p-3 text-left transition-colors ${
                  methodePaiementRenouvellement === "especes"
                    ? "border-primary bg-primary/10"
                    : "border-border bg-card/50 hover:bg-muted/50"
                }`}
              >
                <p className="font-medium">Espèces</p>
                <p className="text-xs text-muted-foreground mt-1">Paiement à l'accueil de la salle.</p>
              </button>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPaiementDialogOpen(false)}>
              Annuler
            </Button>
            <Button
              disabled={isRenewalSubmitting}
              onClick={async () => {
                if (!user || !planEnCoursPaiement) return;

                setIsRenewalSubmitting(true);

                try {
                  await api.post("/api/inscriptions", {
                    user_id: user.id,
                    nom: user.nom,
                    prenom: user.prenom,
                    email: user.email,
                    telephone: user.telephone || "",
                    cin: user.cin || "",
                    certificat_medical: true,
                    assurance: true,
                    photo: true,
                    type_abonnement_demande: planEnCoursPaiement.name,
                    methode_paiement: methodePaiementRenouvellement,
                  });

                  if (methodePaiementRenouvellement === "paymee") {
                    const amount = Number.parseFloat(
                      String(planEnCoursPaiement.price)
                        .replace(/,/g, ".")
                        .replace(/[^\d.]/g, "")
                    );

                    if (!Number.isFinite(amount) || amount <= 0) {
                      throw new Error("Montant Paymee invalide.");
                    }

                    const base = window.location.origin;
                    const paymentRes = await api.post<{
                      success: boolean;
                      payment_url?: string;
                      message?: string;
                    }>("/api/paiements/create-payment", {
                      amount,
                      plan_type: planEnCoursPaiement.name,
                      first_name: user.prenom || "Client",
                      last_name: user.nom || "FitZone",
                      email: user.email,
                      phone: user.telephone || "11111111",
                      note: `renouvellement abonnement - ${planEnCoursPaiement.name}`,
                      orderId: `renouvellement-${Date.now()}`,
                      return_url: `${base}/payment-success`,
                      cancel_url: `${base}/payment-fail`,
                    });

                    if (!paymentRes.success || !paymentRes.payment_url) {
                      throw new Error(paymentRes.message || "Impossible de créer le paiement Paymee.");
                    }

                    toast({
                      title: "Redirection Paymee",
                      description: "Votre demande est créée. Redirection vers Paymee pour payer.",
                    });

                    window.location.href = paymentRes.payment_url;
                    return;
                  }

                  toast({
                    title: "Demande de renouvellement envoyée",
                    description: `Votre demande (Espèces) pour le forfait "${planEnCoursPaiement.name}" a été envoyée. L'administrateur peut valider ou refuser.`,
                  });

                  setPaiementDialogOpen(false);
                  setAbonnementDialogOpen(false);
                  setAbonnementSelectionne("");
                  setPlanEnCoursPaiement(null);
                } catch (error) {
                  const message = error instanceof Error ? error.message : "Impossible d'envoyer la demande de renouvellement.";
                  toast({
                    variant: "destructive",
                    title: "Erreur",
                    description: message,
                  });
                  return;
                } finally {
                  setIsRenewalSubmitting(false);
                }
              }}
            >
              {isRenewalSubmitting
                ? "Traitement..."
                : methodePaiementRenouvellement === "paymee"
                  ? "Payer avec Paymee"
                  : "Envoyer la demande"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default UserPage;
