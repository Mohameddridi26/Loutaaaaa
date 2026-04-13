import { useState, useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Search,
  MoreHorizontal,
  Plus,
  RefreshCw,
  User,
  Users,
  AlertTriangle,
  DollarSign,
  Eye,
  Pause,
  Trash2,
} from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { type Abonnement, type StatutAbonnement, type TypeAbonnement } from "@/lib/abonnements";
import { getDocumentUrl } from "@/lib/api";
import { useAbonnements } from "@/contexts/AbonnementsContext";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { fr } from "date-fns/locale";

const statutConfig: Record<StatutAbonnement, { label: string; className: string }> = {
  actif: { label: "Actif", className: "bg-green-500/20 text-green-500 border-green-500/30" },
  a_renouveler: { label: "À renouveler", className: "bg-amber-500/20 text-amber-500 border-amber-500/30" },
  expire: { label: "Expiré", className: "bg-red-500/20 text-red-500 border-red-500/30" },
  suspendu: { label: "Suspendu", className: "bg-muted text-muted-foreground border-border" },
};

const GEL_FORFAITS: TypeAbonnement[] = ["Trimestriel", "Annuel"];

const methodePaiementLabels: Record<string, string> = {
  carte_bancaire: "Carte bancaire",
  especes: "Espèces",
  virement: "Virement",
  cheque: "Chèque",
};

const AbonnementsPage = () => {
  const { toast } = useToast();
  const { abonnements, renouvelerAbonnement, modifierAbonnement, supprimerAbonnement, mettreEnGel, terminerGel } = useAbonnements();
  const [search, setSearch] = useState("");
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get("tab");
  const activeTab =
    tabParam === "actifs" ||
    tabParam === "a_renouveler" ||
    tabParam === "suspendus" ||
    tabParam === "expires" ||
    tabParam === "tous"
      ? tabParam
      : "tous";
  const [selectedAbonnement, setSelectedAbonnement] = useState<Abonnement | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [gelDialogOpen, setGelDialogOpen] = useState(false);
  const [gelAbonnement, setGelAbonnement] = useState<Abonnement | null>(null);
  const [dateDebutGel, setDateDebutGel] = useState("");
  const [dateFinGel, setDateFinGel] = useState("");
  const [abonnementToDelete, setAbonnementToDelete] = useState<Abonnement | null>(null);

  const openDetails = (a: Abonnement) => {
    setSelectedAbonnement(a);
    setSheetOpen(true);
  };

  const filteredAbonnements = useMemo(() => {
    let filtered = abonnements;

    if (activeTab === "actifs") {
      filtered = filtered.filter((a) => a.statut === "actif");
    } else if (activeTab === "expires") {
      filtered = filtered.filter((a) => a.statut === "expire");
    } else if (activeTab === "a_renouveler") {
      filtered = filtered.filter((a) => a.statut === "a_renouveler");
    } else if (activeTab === "suspendus") {
      filtered = filtered.filter((a) => a.statut === "suspendu");
    }

    if (search.trim()) {
      const q = search.toLowerCase();
      filtered = filtered.filter(
        (a) =>
          a.membreNom.toLowerCase().includes(q) ||
          a.membreEmail.toLowerCase().includes(q) ||
          a.type.toLowerCase().includes(q)
      );
    }

    return filtered;
  }, [abonnements, activeTab, search]);

  const stats = useMemo(() => {
    const actifs = abonnements.filter((a) => a.statut === "actif").length;
    const aRenouveler = abonnements.filter((a) => a.statut === "a_renouveler").length;
    const revenusActifs = abonnements
      .filter((a) => a.statut === "actif")
      .reduce((sum, a) => sum + a.prix, 0);

    return { actifs, aRenouveler, revenusActifs };
  }, [abonnements]);

  const handleRenouveler = async (a: Abonnement) => {
    try {
      await renouvelerAbonnement(a.id, a.type, a.prix);
      toast({ title: "Renouvellement effectué", description: `L'abonnement de ${a.membreNom} a été renouvelé.` });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Erreur lors du renouvellement.";
      toast({ variant: "destructive", title: "Erreur", description: msg });
    }
  };

  const handleSuspendre = async (a: Abonnement) => {
    try {
      await modifierAbonnement(a.id, { statut: "suspendu" });
      toast({ title: "Abonnement suspendu", description: `L'abonnement de ${a.membreNom} a été suspendu.` });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Erreur lors de la suspension.";
      toast({ variant: "destructive", title: "Erreur", description: msg });
    }
  };

  const openGelDialog = (a: Abonnement) => {
    setGelAbonnement(a);
    const today = new Date().toISOString().split("T")[0];
    setDateDebutGel(today);
    const fin = new Date();
    fin.setDate(fin.getDate() + 14);
    setDateFinGel(fin.toISOString().split("T")[0]);
    setGelDialogOpen(true);
  };

  const handleMettreEnGel = async () => {
    if (!gelAbonnement || !dateDebutGel || !dateFinGel) return;
    if (new Date(dateFinGel) <= new Date(dateDebutGel)) {
      toast({ variant: "destructive", title: "Dates invalides", description: "La date de fin doit être après la date de début." });
      return;
    }
    try {
      await mettreEnGel(gelAbonnement.id, dateDebutGel, dateFinGel);
      toast({
        title: "Gel enregistré",
        description: `L'abonnement de ${gelAbonnement.membreNom} est suspendu du ${dateDebutGel} au ${dateFinGel}. La fin d'abonnement a été reportée.`,
      });
      setGelDialogOpen(false);
      setGelAbonnement(null);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Erreur lors du gel.";
      toast({ variant: "destructive", title: "Erreur", description: msg });
    }
  };

  const handleTerminerGel = async (a: Abonnement) => {
    try {
      await terminerGel(a.id);
      toast({ title: "Gel terminé", description: `L'abonnement de ${a.membreNom} est de nouveau actif.` });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Erreur.";
      toast({ variant: "destructive", title: "Erreur", description: msg });
    }
  };

  const canGel = (a: Abonnement) =>
    GEL_FORFAITS.includes(a.type) && a.statut === "actif";
  const isEnGel = (a: Abonnement) =>
    a.statut === "suspendu" && a.gelDebut && a.gelFin;

  const handleSupprimerAbonnement = async () => {
    if (!abonnementToDelete) return;
    try {
      await supprimerAbonnement(abonnementToDelete.id);
      toast({
        title: "Abonnement supprimé",
        description: `L'abonnement de ${abonnementToDelete.membreNom} a été supprimé. Le membre n'a plus cet abonnement.`,
      });
      setAbonnementToDelete(null);
      setSheetOpen(false);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Erreur lors de la suppression.";
      toast({ variant: "destructive", title: "Erreur", description: msg });
    }
  };

  const formatDate = (dateStr: string) =>
    format(new Date(dateStr), "d MMM yyyy", { locale: fr });

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="pt-24 pb-20">
        <div className="container mx-auto px-4 lg:px-8">
          {/* Header */}
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6 mb-8">
            <div>
              <p className="text-primary uppercase tracking-widest text-sm font-semibold">
                Gestion
              </p>
              <h1 className="font-display text-4xl md:text-5xl font-bold mt-1">
                Abonnements <span className="text-gradient-gold">et Membres</span>
              </h1>
              <p className="text-muted-foreground mt-2">
                Suivez le cycle de vie des adhérents et gérez les abonnements.
              </p>
            </div>
            <Button className="btn-primary-glow shrink-0" asChild>
              <Link to="/inscription">
                <Plus className="w-4 h-4 mr-2" />
                Nouvel abonnement
              </Link>
            </Button>
          </div>

          {/* Stats Cards */}
          <div className="grid sm:grid-cols-3 gap-6 mb-8">
            <div className="glass-card p-6">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-primary/20 flex items-center justify-center">
                  <Users className="w-6 h-6 text-primary" />
                </div>
                <div>
                  <p className="font-display text-2xl font-bold">{stats.actifs}</p>
                  <p className="text-muted-foreground text-sm">Abonnements actifs</p>
                </div>
              </div>
            </div>
            <div className="glass-card p-6">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-amber-500/20 flex items-center justify-center">
                  <AlertTriangle className="w-6 h-6 text-amber-500" />
                </div>
                <div>
                  <p className="font-display text-2xl font-bold">{stats.aRenouveler}</p>
                  <p className="text-muted-foreground text-sm">À renouveler</p>
                </div>
              </div>
            </div>
            <div className="glass-card p-6">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-green-500/20 flex items-center justify-center">
                  <DollarSign className="w-6 h-6 text-green-500" />
                </div>
                <div>
                  <p className="font-display text-2xl font-bold">{stats.revenusActifs.toLocaleString("fr-TN")} DT</p>
                  <p className="text-muted-foreground text-sm">Revenus actifs / mois</p>
                </div>
              </div>
            </div>
          </div>

          {/* Table Card */}
          <div className="glass-card p-6">
            <div className="flex flex-col sm:flex-row gap-4 mb-6">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  placeholder="Rechercher par nom, email ou forfait..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9"
                />
              </div>
              <Tabs
                value={activeTab}
                onValueChange={(tab) => {
                  const next = new URLSearchParams(searchParams);
                  if (tab === "tous") {
                    next.delete("tab");
                  } else {
                    next.set("tab", tab);
                  }
                  setSearchParams(next, { replace: true });
                }}
              >
                <TabsList className="bg-secondary">
                  <TabsTrigger value="tous">Tous</TabsTrigger>
                  <TabsTrigger value="actifs">Actifs</TabsTrigger>
                  <TabsTrigger value="a_renouveler">À renouveler</TabsTrigger>
                  <TabsTrigger value="suspendus">En gel</TabsTrigger>
                  <TabsTrigger value="expires">Expirés</TabsTrigger>
                </TabsList>
              </Tabs>
            </div>

            <div className="rounded-lg border border-border overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow className="border-border hover:bg-transparent">
                    <TableHead>Membre</TableHead>
                    <TableHead>Forfait</TableHead>
                    <TableHead>Début</TableHead>
                    <TableHead>Fin</TableHead>
                    <TableHead>Statut</TableHead>
                    <TableHead>Prix</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredAbonnements.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center py-12 text-muted-foreground">
                        Aucun abonnement trouvé
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredAbonnements.map((abonnement) => (
                      <TableRow key={abonnement.id} className="border-border">
                        <TableCell>
                          <div>
                            <p className="font-semibold">{abonnement.membreNom}</p>
                            <p className="text-xs text-muted-foreground">{abonnement.membreEmail}</p>
                          </div>
                        </TableCell>
                        <TableCell>{abonnement.type}</TableCell>
                        <TableCell>{formatDate(abonnement.dateDebut)}</TableCell>
                        <TableCell>{formatDate(abonnement.dateFin)}</TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={statutConfig[abonnement.statut].className}
                          >
                            {statutConfig[abonnement.statut].label}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-medium">{abonnement.prix.toLocaleString("fr-TN")} DT</TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-2">
                            <Button variant="ghost" size="icon" onClick={() => openDetails(abonnement)}>
                              <Eye className="w-4 h-4" />
                            </Button>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon">
                                  <MoreHorizontal className="w-4 h-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" className="w-48">
                                <DropdownMenuItem onClick={() => openDetails(abonnement)}>
                                  <Eye className="w-4 h-4 mr-2" />
                                  Voir détails
                                </DropdownMenuItem>
                                {(abonnement.statut === "actif" || abonnement.statut === "suspendu") && (
                                  <>
                                    <DropdownMenuItem onClick={() => handleRenouveler(abonnement)}>
                                      <RefreshCw className="w-4 h-4 mr-2" />
                                      Renouveler
                                    </DropdownMenuItem>
                                    {canGel(abonnement) && (
                                      <DropdownMenuItem onClick={() => openGelDialog(abonnement)}>
                                        <Pause className="w-4 h-4 mr-2" />
                                        Mettre en gel
                                      </DropdownMenuItem>
                                    )}
                                    {isEnGel(abonnement) && (
                                      <DropdownMenuItem onClick={() => handleTerminerGel(abonnement)}>
                                        <RefreshCw className="w-4 h-4 mr-2" />
                                        Terminer le gel
                                      </DropdownMenuItem>
                                    )}
                                    <DropdownMenuItem
                                      className="text-destructive focus:text-destructive"
                                      onClick={() => setAbonnementToDelete(abonnement)}
                                    >
                                      <Trash2 className="w-4 h-4 mr-2" />
                                      Supprimer l'abonnement
                                    </DropdownMenuItem>
                                  </>
                                )}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>

          {/* Sheet Détails */}
          <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
            <SheetContent className="w-full sm:max-w-md">
              <SheetHeader>
                <SheetTitle>Détails de l'abonnement</SheetTitle>
                <SheetDescription>
                  Informations complètes du dossier
                </SheetDescription>
              </SheetHeader>
              {selectedAbonnement && (
                <div className="mt-6 space-y-6">
                  <div>
                    <h4 className="text-sm font-medium text-muted-foreground mb-2">Membre</h4>
                    <div className="mb-3">
                      {selectedAbonnement.membreProfilePhotoPath ? (
                        <img
                          src={getDocumentUrl(selectedAbonnement.membreProfilePhotoPath)}
                          alt={`Photo ${selectedAbonnement.membreNom}`}
                          className="w-20 h-20 rounded-full object-cover border border-primary/30"
                        />
                      ) : (
                        <div className="w-20 h-20 rounded-full bg-primary/15 flex items-center justify-center">
                          <User className="w-8 h-8 text-primary" />
                        </div>
                      )}
                    </div>
                    <p className="font-semibold text-lg">{selectedAbonnement.membreNom}</p>
                    <p className="text-sm">{selectedAbonnement.membreEmail}</p>
                    <p className="text-sm">{selectedAbonnement.membreTel}</p>
                  </div>
                  <div>
                    <h4 className="text-sm font-medium text-muted-foreground mb-2">Abonnement</h4>
                    <div className="space-y-1">
                      <p><span className="text-muted-foreground">Forfait:</span> {selectedAbonnement.type}</p>
                      <p><span className="text-muted-foreground">Prix:</span> {selectedAbonnement.prix.toLocaleString("fr-TN")} DT</p>
                      <p><span className="text-muted-foreground">Début:</span> {formatDate(selectedAbonnement.dateDebut)}</p>
                      <p><span className="text-muted-foreground">Fin:</span> {formatDate(selectedAbonnement.dateFin)}</p>
                      {isEnGel(selectedAbonnement) && selectedAbonnement.gelDebut && selectedAbonnement.gelFin && (
                        <p className="text-amber-600">
                          Gel du {formatDate(selectedAbonnement.gelDebut)} au {formatDate(selectedAbonnement.gelFin)}
                        </p>
                      )}
                      <p><span className="text-muted-foreground">Renouvellement auto:</span> {selectedAbonnement.renouvellementAuto ? "Oui" : "Non"}</p>
                      <p><span className="text-muted-foreground">Type de paiement:</span> {selectedAbonnement.methodePaiement ? methodePaiementLabels[selectedAbonnement.methodePaiement] ?? selectedAbonnement.methodePaiement : "—"}</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-4">
                    {(selectedAbonnement.statut === "actif" || selectedAbonnement.statut === "suspendu") && (
                      <>
                        <Button
                          size="sm"
                          className="btn-primary-glow"
                          onClick={() => handleRenouveler(selectedAbonnement)}
                        >
                          <RefreshCw className="w-4 h-4 mr-1" />
                          Renouveler
                        </Button>
                        {canGel(selectedAbonnement) && (
                          <Button size="sm" variant="outline" onClick={() => { setSheetOpen(false); openGelDialog(selectedAbonnement); }}>
                            <Pause className="w-4 h-4 mr-1" />
                            Mettre en gel
                          </Button>
                        )}
                        {isEnGel(selectedAbonnement) && (
                          <Button size="sm" variant="outline" onClick={() => handleTerminerGel(selectedAbonnement)}>
                            <RefreshCw className="w-4 h-4 mr-1" />
                            Terminer le gel
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-destructive border-destructive/50 hover:bg-destructive/10"
                          onClick={() => { setSheetOpen(false); setAbonnementToDelete(selectedAbonnement); }}
                        >
                          <Trash2 className="w-4 h-4 mr-1" />
                          Supprimer l'abonnement
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              )}
            </SheetContent>
          </Sheet>

          {/* Dialog confirmation suppression */}
          <Dialog open={!!abonnementToDelete} onOpenChange={(open) => { if (!open) setAbonnementToDelete(null); }}>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>Supprimer l'abonnement</DialogTitle>
                <DialogDescription>
                  {abonnementToDelete && (
                    <>
                      Êtes-vous sûr de vouloir supprimer définitivement l'abonnement de <strong>{abonnementToDelete.membreNom}</strong> ({abonnementToDelete.type}) ? Le membre n'aura plus cet abonnement sur son espace. Cette action est irréversible.
                    </>
                  )}
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button variant="outline" onClick={() => setAbonnementToDelete(null)}>
                  Annuler
                </Button>
                <Button variant="destructive" onClick={handleSupprimerAbonnement}>
                  <Trash2 className="w-4 h-4 mr-2" />
                  Supprimer
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          {/* Dialog Mettre en gel */}
          <Dialog open={gelDialogOpen} onOpenChange={(open) => { if (!open) { setGelDialogOpen(false); setGelAbonnement(null); } }}>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>Mettre l'abonnement en gel</DialogTitle>
                <DialogDescription>
                  Suspension temporaire (Trimestriel / Annuel). La fin d'abonnement sera reportée d'autant de jours. Réservé aux forfaits Trimestriel et Annuel.
                </DialogDescription>
              </DialogHeader>
              {gelAbonnement && (
                <div className="space-y-4 py-4">
                  <p className="text-sm text-muted-foreground">
                    Membre : <span className="font-medium text-foreground">{gelAbonnement.membreNom}</span> — {gelAbonnement.type}
                  </p>
                  <div className="space-y-2">
                    <Label htmlFor="date-debut-gel">Début du gel</Label>
                    <Input
                      id="date-debut-gel"
                      type="date"
                      value={dateDebutGel}
                      onChange={(e) => setDateDebutGel(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="date-fin-gel">Fin du gel</Label>
                    <Input
                      id="date-fin-gel"
                      type="date"
                      value={dateFinGel}
                      onChange={(e) => setDateFinGel(e.target.value)}
                    />
                  </div>
                </div>
              )}
              <DialogFooter>
                <Button variant="outline" onClick={() => setGelDialogOpen(false)}>
                  Annuler
                </Button>
                <Button onClick={handleMettreEnGel}>
                  <Pause className="w-4 h-4 mr-2" />
                  Mettre en gel
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default AbonnementsPage;
