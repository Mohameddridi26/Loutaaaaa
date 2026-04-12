import { Link, useLocation } from "react-router-dom";
import { Hourglass, ShieldCheck } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";

const WaitingApprovalPage = () => {
  const location = useLocation();
  const inscriptionId =
    location.state && typeof location.state === "object" && "inscriptionId" in location.state
      ? String((location.state as { inscriptionId?: string | null }).inscriptionId || "")
      : "";

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="pt-24 pb-20">
        <div className="container mx-auto px-4 lg:px-8 max-w-2xl text-center">
          <div className="glass-card p-8 md:p-10">
            <div className="flex justify-center mb-4">
              <div className="relative">
                <Hourglass className="w-14 h-14 text-amber-500" />
                <ShieldCheck className="w-6 h-6 text-primary absolute -bottom-1 -right-1" />
              </div>
            </div>
            <h1 className="font-display text-3xl font-bold mb-3">En attente de validation admin</h1>
            <p className="text-muted-foreground mb-2">
              Votre dossier a été soumis automatiquement après paiement et est maintenant en attente d'approbation.
            </p>
            <p className="text-sm text-muted-foreground mb-6">
              Vous recevrez l'accès membre dès validation par un administrateur.
            </p>
            {inscriptionId && (
              <p className="text-xs text-muted-foreground mb-6">Référence dossier: {inscriptionId}</p>
            )}
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <Button asChild>
                <Link to="/login">Se connecter plus tard</Link>
              </Button>
              <Button variant="outline" asChild>
                <Link to="/">Retour accueil</Link>
              </Button>
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default WaitingApprovalPage;
