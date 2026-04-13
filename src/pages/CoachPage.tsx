import { useState, useMemo, useEffect, useRef } from "react";
import { Link, useParams, useNavigate, useLocation } from "react-router-dom";
import {
  Calendar,
  Clock,
  MapPin,
  Users,
  CheckCircle,
  AlertTriangle,
  Send,
  Trash2,
} from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import CalendarPreview from "@/components/CalendarPreview";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { api, getDocumentUrl } from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";
import { useSeances } from "@/contexts/SeancesContext";
import { useReservations } from "@/contexts/ReservationsContext";
import { useReports } from "@/contexts/ReportsContext";
import { useNotifications } from "@/contexts/NotificationsContext";
import { useToast } from "@/hooks/use-toast";
import { coursData } from "@/lib/cours";
import { typesReportConfig, statutReportConfig, type TypeReport } from "@/lib/reports";
import { Textarea } from "@/components/ui/textarea";
const COACH_TABS = ["profil", "seances", "signalements"] as const;
type CoachTab = (typeof COACH_TABS)[number];
const CIN_REGEX = /^(044|099|144|188)\d{5}$/;
const TELEPHONE_REGEX = /^[9524]\d{7}$/;

const CoachPage = () => {
  const { tab: tabParam } = useParams<{ tab?: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const currentTab: CoachTab =
    tabParam && COACH_TABS.includes(tabParam as CoachTab)
      ? (tabParam as CoachTab)
      : "profil";

  const { user, updateProfile } = useAuth();
  const { seances, modifierSeance } = useSeances();
  const { reservations, getReservationsSeance } = useReservations();
  const { getReportsAuteur, ajouterReport, supprimerReportApi, refetch: refetchReports } = useReports();
  const { markAsConsulted } = useNotifications();
  const { toast } = useToast();
  
  const [reportDialogOpen, setReportDialogOpen] = useState(false);
  const [nouveauReport, setNouveauReport] = useState({
    type: "" as TypeReport | "",
    titre: "",
    description: "",
  });

  const [editProfilDialogOpen, setEditProfilDialogOpen] = useState(false);
  const [profilModifie, setProfilModifie] = useState({
    nom: user?.nom || "",
    prenom: user?.prenom || "",
    telephone: user?.telephone || "",
    cin: user?.cin || "",
  });
  const [profilePhotoFile, setProfilePhotoFile] = useState<File | null>(null);
  const [profilePhotoPreview, setProfilePhotoPreview] = useState<string | null>(null);
  const [profilePhotoRemoved, setProfilePhotoRemoved] = useState(false);
  const profilePhotoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (user) {
      setProfilModifie({
        nom: user.nom || "",
        prenom: user.prenom || "",
        telephone: user.telephone || "",
        cin: user.cin || "",
      });
    }
  }, [user]);

  useEffect(() => {
    if (location.pathname === "/espace-coach") navigate("/espace-coach/profil", { replace: true });
  }, [location.pathname, navigate]);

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

  // Nom complet du coach (utilisé pour filtrer les séances)
  const nomCompletCoach = user ? `${user.prenom} ${user.nom}`.trim() : "";

  // Séances du coach (filtrées par nom du coach)
  const seancesCoach = useMemo(() => {
    if (!nomCompletCoach) return [];
    // Filtrer les séances où le coach correspond exactement
    const filtered = seances.filter((s) => s.coach.trim() === nomCompletCoach);
    return filtered;
  }, [seances, nomCompletCoach]);

  // Séances triées par date et heure
  const seancesTriees = useMemo(() => {
    return [...seancesCoach].sort((a, b) => {
      const dateCompare = a.date.localeCompare(b.date);
      if (dateCompare !== 0) return dateCompare;
      return a.heureDebut.localeCompare(b.heureDebut);
    });
  }, [seancesCoach]);

  const formatDate = (dateStr: string) => format(new Date(dateStr), "d MMMM yyyy", { locale: fr });

  // Fonction: consulterSeances() - Affiche les séances du coach
  const seancesAvecDetails = useMemo(() => {
    return seancesTriees.map((seance) => {
      const reservationsSeance = getReservationsSeance(seance.id);
      return {
        ...seance,
        nombreInscrits: reservationsSeance.length,
        capacite: seance.capaciteMax || 0,
      };
    });
  }, [seancesTriees, getReservationsSeance]);



  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="pt-24 pb-20">
        <div className="container mx-auto px-4 lg:px-8">
          {/* Header */}
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6 mb-8">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-full bg-primary/20 flex items-center justify-center font-display text-2xl font-bold text-primary overflow-hidden">
                {user?.profile_photo_path ? (
                  <img
                    src={getDocumentUrl(user.profile_photo_path)}
                    alt="Photo de profil"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <>
                    {user?.prenom.charAt(0)}{user?.nom.charAt(0)}
                  </>
                )}
              </div>
              <div>
                <p className="text-primary uppercase tracking-widest text-sm font-semibold">
                  Espace Coach
                </p>
                <h1 className="font-display text-4xl md:text-5xl font-bold">
                  Bonjour, <span className="text-gradient-gold">{user?.prenom}</span>
                </h1>
                <p className="text-muted-foreground mt-1">
                  Gérez votre planning et vos séances.
                </p>
              </div>
            </div>
          </div>

          {/* Tabs - la nav est dans la navbar en haut */}
          <div className="glass-card p-6">
            <Tabs
              value={currentTab}
              className="w-full"
              onValueChange={(v) => navigate(`/espace-coach/${v}`)}
            >
              {/* Tab: Profil */}
              <TabsContent value="profil">
                <h2 className="font-display text-xl font-bold mb-4">Mon profil</h2>
                <p className="text-muted-foreground mb-6">
                  Vos informations personnelles et de contact.
                </p>
                <div className="grid md:grid-cols-2 gap-6">
                  <Card className="bg-secondary/30 border-border">
                    <CardHeader>
                      <CardTitle className="text-base">Identité</CardTitle>
                      <CardDescription>Informations personnelles</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-2">
                      {user?.profile_photo_path && (
                        <div className="flex justify-center pb-2">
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
                      <p><span className="text-muted-foreground">Rôle:</span> Coach</p>
                    </CardContent>
                  </Card>
                  <Card className="bg-secondary/30 border-border">
                    <CardHeader>
                      <CardTitle className="text-base">Modifier mon profil</CardTitle>
                      <CardDescription>Mettez à jour vos informations personnelles</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setProfilModifie({
                            nom: user?.nom || "",
                            prenom: user?.prenom || "",
                            telephone: user?.telephone || "",
                            cin: user?.cin || "",
                          });
                          setProfilePhotoFile(null);
                          setProfilePhotoPreview(null);
                          setProfilePhotoRemoved(false);
                          setEditProfilDialogOpen(true);
                        }}
                      >
                        Modifier mon profil
                      </Button>
                    </CardContent>
                  </Card>
                </div>
              </TabsContent>

              {/* Tab: Séances - toutes les séances (passées et à venir) */}
              <TabsContent value="seances">
                <h2 className="font-display text-xl font-bold mb-4">Mes séances</h2>
                <p className="text-muted-foreground mb-6">
                  Consultez toutes vos séances passées et à venir.
                </p>
                <div className="mb-6">
                  <CalendarPreview embedded />
                </div>
                {seancesAvecDetails.length === 0 ? (
                  <div className="text-center py-12 text-muted-foreground">
                    <Calendar className="w-12 h-12 mx-auto mb-4 opacity-50" />
                    <p className="font-medium text-lg">Aucune séance</p>
                    <p className="text-sm mt-2">Vous n'avez pas encore de séances assignées.</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {seancesAvecDetails.map((seance) => {
                      const reservationsSeance = getReservationsSeance(seance.id);
                      const dateSeance = new Date(seance.date + "T" + seance.heureDebut);
                      const maintenant = new Date();
                      const estPasse = dateSeance < maintenant;

                      return (
                        <Card key={seance.id} className={`bg-secondary/30 border-border ${estPasse ? "opacity-90" : ""}`}>
                          <CardContent className="p-4">
                            <div className="flex items-start justify-between">
                              <div className="flex items-start gap-4 flex-1">
                                <div className="w-12 h-12 rounded-lg bg-primary/20 flex items-center justify-center">
                                  <Calendar className="w-6 h-6 text-primary" />
                                </div>
                                <div className="flex-1">
                                  <div className="flex items-center gap-2 mb-1">
                                    <p className="font-semibold">
                                      {coursData[seance.activite]?.nom || seance.activite}
                                    </p>
                                    {estPasse && (
                                      <Badge variant="secondary" className="text-xs">
                                        Passée
                                      </Badge>
                                    )}
                                    {seance.completee && (
                                      <Badge variant="outline" className="text-xs bg-green-500/20 text-green-500 border-green-500/30">
                                        <CheckCircle className="w-3 h-3 mr-1 inline" />
                                        Complétée
                                      </Badge>
                                    )}
                                  </div>
                                  <p className="text-sm text-muted-foreground">
                                    {formatDate(seance.date)} de {seance.heureDebut} à {seance.heureFin}
                                  </p>
                                  <p className="text-xs text-muted-foreground mt-1">
                                    <MapPin className="w-3 h-3 inline mr-1" />
                                    {seance.salle}
                                  </p>
                                  <p className="text-xs text-muted-foreground mt-1">
                                    <Users className="w-3 h-3 inline mr-1" />
                                    {reservationsSeance.length} / {seance.capacite} inscrits
                                  </p>
                                </div>
                              </div>
                              {seance.completee && (
                                <div className="flex items-center gap-2 text-green-500">
                                  <CheckCircle className="w-5 h-5" />
                                  <span className="text-sm font-medium">Séance complétée</span>
                                </div>
                              )}
                              {!seance.completee && estPasse && (
                                <div className="flex items-center gap-2 text-muted-foreground">
                                  <Clock className="w-4 h-4" />
                                  <span className="text-sm">En attente de confirmation</span>
                                </div>
                              )}
                            </div>
                          </CardContent>
                        </Card>
                      );
                    })}
                  </div>
                )}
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

      {/* Dialog: Modifier le profil */}
      <Dialog open={editProfilDialogOpen} onOpenChange={setEditProfilDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Modifier mon profil</DialogTitle>
            <DialogDescription>
              Mettez à jour vos informations personnelles.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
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
                  id="coach-profile-photo-change"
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
                        setProfilePhotoPreview(typeof evt.target?.result === "string" ? evt.target.result : null);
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
                onChange={(e) => setProfilModifie((prev) => ({ ...prev, cin: e.target.value }))}
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setEditProfilDialogOpen(false);
                setProfilePhotoFile(null);
                setProfilePhotoPreview(null);
                setProfilePhotoRemoved(false);
              }}
            >
              Annuler
            </Button>
            <Button
              onClick={async () => {
                if (!user || !profilModifie.nom || !profilModifie.prenom) {
                  toast({
                    variant: "destructive",
                    title: "Champs manquants",
                    description: "Le nom et le prénom sont obligatoires.",
                  });
                  return;
                }

                const normalizedCin = String(profilModifie.cin ?? "").replace(/\D/g, "");
                const normalizedTelephone = String(profilModifie.telephone ?? "").replace(/\D/g, "");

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

                let profilePhotoPath: string | undefined;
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

                const result = await updateProfile(user.id, {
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
              }}
            >
              Enregistrer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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
                  auteurRole: "coach",
                  type: nouveauReport.type,
                  titre: nouveauReport.titre,
                  description: nouveauReport.description,
                });
                if (result.success) {
                  toast({
                    title: "Signalement envoyé",
                    description: "Votre signalement a été envoyé à l'administrateur. Vous recevrez sa réponse ici.",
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
    </div>
  );
};

export default CoachPage;
