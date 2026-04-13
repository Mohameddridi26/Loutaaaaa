import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import {
  FileText,
  User,
  Mail,
  Calendar,
  CreditCard,
  CheckCircle,
  XCircle,
  Loader2,
  Inbox,
  ArrowLeft,
  Sparkles,
  FileCheck,
  FileX,
  Banknote,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { api, getDocumentUrl } from "@/lib/api";
import { useInscriptions } from "@/contexts/InscriptionsContext";
import { format } from "date-fns";
import { fr } from "date-fns/locale";

interface Dossier {
  certificat_medical: boolean;
  assurance: boolean;
  photo: boolean;
  methode_paiement: string | null;
  pieces_manquantes: string[];
}

interface Demande {
  id: string;
  status?: "PENDING" | "APPROVED" | "REJECTED";
  demande_type?: "inscription" | "renouvellement";
  nom: string;
  prenom: string;
  email: string;
  profile_photo_path: string | null;
  telephone: string | null;
  cin: string | null;
  type_abonnement: string | null;
  date_of_birth: string | null;
  date_inscription: string | null;
  created_at: string | null;
  dossier?: Dossier;
}

const methodePaiementLabel: Record<string, string> = {
  carte_bancaire: "Carte bancaire",
  especes: "Espèces (liquide)",
  virement: "Virement",
  cheque: "Chèque",
};

const DemandesInscriptionPage = () => {
  const { toast } = useToast();
  const { refetch: refetchInscriptions } = useInscriptions();
  const [demandes, setDemandes] = useState<Demande[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionId, setActionId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const fetchDemandes = async () => {
    setLoading(true);
    try {
      const data = await api.get<{ demandes: Demande[] }>("/api/demandes-inscription");
      if (data.success && Array.isArray(data.demandes)) {
        setDemandes(data.demandes);
      } else {
        setDemandes([]);
      }
    } catch {
      setDemandes([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDemandes();
  }, []);

  const handleAccept = async (userId: string) => {
    setActionId(userId);
    try {
      const demande = demandes.find((d) => d.id === userId);
      const res = await api.post<{ message?: string; membre?: { numero_membre: string } }>(
        `/api/demandes-inscription/${userId}/accept`
      );
      if (res.success) {
        toast({
          title: "Demande acceptée",
          description: res.message
            || (demande?.demande_type === "renouvellement"
              ? "Le renouvellement a été validé et l'abonnement est actif."
              : res.membre?.numero_membre
                ? `Membre actif. N° ${res.membre.numero_membre}`
                : "L'abonnement a été activé."),
        });
        await refetchInscriptions();
        await fetchDemandes();
      }
    } catch (err: unknown) {
      const msg = err && typeof err === "object" && "message" in err ? String((err as { message: string }).message) : "Erreur";
      toast({ variant: "destructive", title: "Erreur", description: msg });
    } finally {
      setActionId(null);
    }
  };

  const handleRefuse = async (userId: string) => {
    const demande = demandes.find((d) => d.id === userId);
    const confirmMessage = demande?.demande_type === "renouvellement"
      ? "Refuser cette demande de renouvellement ?"
      : "Refuser cette demande ? Le membre ne pourra pas accéder à l'espace membre.";
    if (!confirm(confirmMessage)) return;
    setActionId(userId);
    try {
      await api.post(`/api/demandes-inscription/${userId}/refuse`);
      toast({
        title: "Demande refusée",
        description: demande?.demande_type === "renouvellement"
          ? "Le renouvellement a été refusé."
          : "Le membre a été notifié du refus.",
      });
      await refetchInscriptions();
      await fetchDemandes();
    } catch (err: unknown) {
      const msg = err && typeof err === "object" && "message" in err ? String((err as { message: string }).message) : "Erreur";
      toast({ variant: "destructive", title: "Erreur", description: msg });
    } finally {
      setActionId(null);
    }
  };

  const formatDate = (d: string | null) =>
    d ? format(new Date(d), "d MMMM yyyy", { locale: fr }) : "—";

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="pt-24 pb-20">
        <div className="container mx-auto px-4 lg:px-8">
          <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <Button variant="ghost" size="sm" asChild className="mb-2 -ml-2">
                <Link to="/admin" className="text-muted-foreground hover:text-foreground">
                  <ArrowLeft className="w-4 h-4 mr-2" />
                  Retour admin
                </Link>
              </Button>
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-primary/20 flex items-center justify-center">
                  <FileText className="w-6 h-6 text-primary" />
                </div>
                <div>
                  <h1 className="font-display text-3xl font-bold flex items-center gap-2">
                    Demandes d'inscription
                    <Sparkles className="w-6 h-6 text-primary/80" />
                  </h1>
                  <p className="text-muted-foreground text-sm mt-0.5">
                    Gérez ici les demandes d'inscription et de renouvellement. Les renouvellements validés réactivent l'abonnement du membre.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {loading ? (
            <div className="flex flex-col items-center justify-center py-24 text-muted-foreground">
              <Loader2 className="w-10 h-10 animate-spin mb-4" />
              <p>Chargement des demandes...</p>
            </div>
          ) : demandes.length === 0 ? (
            <Card className="border-dashed border-2 border-primary/30 bg-primary/5">
              <CardContent className="flex flex-col items-center justify-center py-16">
                <Inbox className="w-16 h-16 text-primary/50 mb-4" />
                <h3 className="font-display text-xl font-semibold mb-2">Aucune demande en attente</h3>
                <p className="text-muted-foreground text-center max-w-sm">
                  Les nouvelles inscriptions apparaîtront ici. En attendant, tout est à jour.
                </p>
                <Button variant="outline" asChild className="mt-6">
                  <Link to="/admin">Retour au tableau de bord</Link>
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-6 sm:grid-cols-1 lg:grid-cols-2">
              {demandes.map((d) => (
                <Card
                  key={d.id}
                  className="overflow-hidden border-2 border-border hover:border-primary/40 transition-colors bg-card/50 backdrop-blur"
                >
                  <div className="h-1 bg-gradient-to-r from-primary via-primary/80 to-primary/40" />
                  <CardHeader className="pb-2">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-primary/20 flex items-center justify-center shrink-0 overflow-hidden">
                          {d.profile_photo_path ? (
                            <img
                              src={getDocumentUrl(d.profile_photo_path)}
                              alt={`Photo ${d.prenom} ${d.nom}`}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <User className="w-5 h-5 text-primary" />
                          )}
                        </div>
                        <div>
                          <h3 className="font-display font-bold text-lg">
                            {d.prenom} {d.nom}
                          </h3>
                          <div className="mt-1">
                            <Badge variant="outline" className="bg-amber-500/20 text-amber-600 border-amber-500/30">
                              {d.status || "PENDING"}
                            </Badge>
                            <Badge
                              variant="outline"
                              className="ml-2 bg-primary/15 text-primary border-primary/30"
                            >
                              {d.demande_type === "renouvellement" ? "Renouvellement" : "Inscription"}
                            </Badge>
                          </div>
                          <div className="flex items-center gap-1.5 text-sm text-muted-foreground mt-0.5">
                            <Mail className="w-3.5 h-3.5" />
                            {d.email}
                          </div>
                        </div>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex flex-wrap gap-3 text-sm">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1">
                        <CreditCard className="w-3.5 h-3.5 text-primary" />
                        {d.type_abonnement || "Non renseigné"}
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1">
                        <Calendar className="w-3.5 h-3.5 text-primary" />
                        {formatDate(d.date_of_birth)}
                      </span>
                    </div>

                    {/* Détails du dossier : documents & pièces manquantes */}
                    {d.dossier && (
                      <div className="rounded-lg border border-border bg-muted/30 overflow-hidden">
                        <button
                          type="button"
                          className="w-full flex items-center justify-between px-4 py-3 text-left text-sm font-medium hover:bg-muted/50 transition-colors"
                          onClick={() => setExpandedId(expandedId === d.id ? null : d.id)}
                        >
                          <span className="flex items-center gap-2">
                            <FileText className="w-4 h-4 text-primary" />
                            Détails du dossier
                            {d.dossier.pieces_manquantes.length > 0 && (
                              <span className="rounded-full bg-amber-500/20 text-amber-600 dark:text-amber-400 text-xs px-2 py-0.5">
                                {d.dossier.pieces_manquantes.length} pièce(s) manquante(s)
                              </span>
                            )}
                          </span>
                          {expandedId === d.id ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                        </button>
                        {expandedId === d.id && (
                          <div className="px-4 pb-4 pt-0 space-y-3 text-sm border-t border-border">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-3">
                              <div className="flex items-center gap-2">
                                {d.dossier.photo ? (
                                  <FileCheck className="w-4 h-4 text-green-600 shrink-0" />
                                ) : (
                                  <FileX className="w-4 h-4 text-amber-600 shrink-0" />
                                )}
                                <span className={d.dossier.photo ? "text-muted-foreground" : "text-amber-600"}>
                                  Photo d'identité : {d.dossier.photo ? "Fournie" : "Manquante"}
                                </span>
                              </div>
                              <div className="flex items-center gap-2">
                                {d.dossier.certificat_medical ? (
                                  <FileCheck className="w-4 h-4 text-green-600 shrink-0" />
                                ) : (
                                  <FileX className="w-4 h-4 text-amber-600 shrink-0" />
                                )}
                                <span className={d.dossier.certificat_medical ? "text-muted-foreground" : "text-amber-600"}>
                                  Certificat médical : {d.dossier.certificat_medical ? "Fourni" : "Manquant"}
                                </span>
                              </div>
                              <div className="flex items-center gap-2">
                                {d.dossier.assurance ? (
                                  <FileCheck className="w-4 h-4 text-green-600 shrink-0" />
                                ) : (
                                  <FileX className="w-4 h-4 text-muted-foreground shrink-0" />
                                )}
                                <span className="text-muted-foreground">
                                  Assurance : {d.dossier.assurance ? "Fournie" : "Non fournie"}
                                </span>
                              </div>
                              {d.dossier.methode_paiement && (
                                <div className="flex items-center gap-2 sm:col-span-2">
                                  <Banknote className="w-4 h-4 text-primary shrink-0" />
                                  <span className="text-muted-foreground">
                                    Paiement : {methodePaiementLabel[d.dossier.methode_paiement] ?? d.dossier.methode_paiement}
                                  </span>
                                </div>
                              )}
                            </div>
                            {d.telephone && (
                              <p className="text-muted-foreground">
                                <span className="font-medium">Téléphone :</span> {d.telephone}
                              </p>
                            )}
                            <div className="pt-1">
                              <p className="text-muted-foreground font-medium mb-2">Photo de profil :</p>
                              {d.profile_photo_path ? (
                                <img
                                  src={getDocumentUrl(d.profile_photo_path)}
                                  alt={`Photo profil ${d.prenom} ${d.nom}`}
                                  className="w-20 h-20 rounded-full object-cover border border-primary/30"
                                />
                              ) : (
                                <p className="text-sm text-muted-foreground">Non fournie</p>
                              )}
                            </div>
                            {d.cin && (
                              <p className="text-muted-foreground">
                                <span className="font-medium">CIN :</span> {d.cin}
                              </p>
                            )}
                            {d.date_of_birth && (
                              <p className="text-muted-foreground">
                                <span className="font-medium">Date de naissance :</span> {formatDate(d.date_of_birth)}
                              </p>
                            )}
                            {d.dossier.pieces_manquantes.length > 0 && (
                              <div className="rounded-md bg-amber-500/10 border border-amber-500/30 p-3">
                                <p className="font-medium text-amber-700 dark:text-amber-400 mb-1">Pièces manquantes :</p>
                                <ul className="list-disc list-inside text-amber-700/90 dark:text-amber-300/90 space-y-0.5">
                                  {d.dossier.pieces_manquantes.map((piece, idx) => (
                                    <li key={idx}>{piece}</li>
                                  ))}
                                </ul>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="flex gap-2 pt-2">
                      <Button
                        size="sm"
                        className="flex-1 bg-green-600 hover:bg-green-700"
                        onClick={() => handleAccept(d.id)}
                        disabled={actionId !== null}
                      >
                        {actionId === d.id ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <>
                            <CheckCircle className="w-4 h-4 mr-2" />
                            {d.demande_type === "renouvellement" ? "Accepter le renouvellement" : "Accepter la demande"}
                          </>
                        )}
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        className="flex-1"
                        onClick={() => handleRefuse(d.id)}
                        disabled={actionId !== null}
                      >
                        {actionId === d.id ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <>
                            <XCircle className="w-4 h-4 mr-2" />
                            {d.demande_type === "renouvellement" ? "Refuser le renouvellement" : "Refuser la demande"}
                          </>
                        )}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default DemandesInscriptionPage;
