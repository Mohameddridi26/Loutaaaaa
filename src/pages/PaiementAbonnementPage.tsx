import { useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { ArrowLeft, ShieldCheck, CreditCard } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import type { TypeAbonnement } from "@/lib/abonnements";

const plans: Record<TypeAbonnement, { label: string; montant: number }> = {
  Mensuel: { label: "Mensuel", montant: 160 },
  Trimestriel: { label: "Trimestriel", montant: 420 },
  Annuel: { label: "Annuel", montant: 1460 },
};

const PaiementAbonnementPage = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [searchParams] = useSearchParams();
  const typeAbonnement = (searchParams.get("type") as TypeAbonnement) || "Mensuel";
  const [isPaying, setIsPaying] = useState(false);
  const plan = plans[typeAbonnement] ?? plans.Mensuel;

  const handlePayerAbonnement = async () => {
    try {
      setIsPaying(true);
      const base = window.location.origin;
      const paymentBody = {
        amount: plan.montant,
        plan_type: plan.label,
        note: `abonnement salle - ${plan.label}`,
        first_name: user.prenom,
        last_name: user.nom,
        email: user.email,
        phone: user.telephone || "11111111",
        return_url: `${base}/payment-success`,
        cancel_url: `${base}/payment-fail`,
      };

      console.log("create-payment request body:", paymentBody);

      const res = await api.post<{ success: boolean; payment_url?: string; message?: string }>(
        "/api/paiements/create-payment",
        paymentBody,
        {
          headers: {
            "Content-Type": "application/json",
          },
        }
      );
      if (res.success && res.payment_url) {
        window.location.href = res.payment_url;
        return;
      }
      throw new Error(res.message || "Impossible de créer le paiement.");
    } catch (err: unknown) {
      const e = err as { data?: { error?: string; message?: string }; message?: string };
      toast({
        variant: "destructive",
        title: "Paiement Paymee",
        description: e?.data?.error || e?.data?.message || e?.message || "Erreur lors de l'initialisation du paiement.",
      });
    } finally {
      setIsPaying(false);
    }
  };

  if (!user) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <main className="pt-24 pb-20">
          <div className="container mx-auto px-4 lg:px-8 text-center">
            <p className="text-muted-foreground">Vous devez être connecté pour accéder à cette page.</p>
            <Button asChild className="mt-4">
              <Link to="/login">Se connecter</Link>
            </Button>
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
        <div className="container mx-auto px-4 lg:px-8 max-w-3xl">
          <Button variant="ghost" asChild className="mb-6">
            <Link to="/tarifs">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Retour aux tarifs
            </Link>
          </Button>

          <div className="glass-card p-6 md:p-10">
            <div className="mb-8">
              <h1 className="font-display text-3xl md:text-4xl font-bold mb-2">Paiement de votre abonnement</h1>
              <p className="text-muted-foreground">
                Paiement sécurisé via Paymee sandbox. Le montant dépend du forfait choisi.
              </p>
            </div>

            <div className="bg-secondary/50 rounded-lg p-6 mb-8 space-y-3">
              <div className="flex justify-between gap-4">
                <span className="text-muted-foreground">Membre</span>
                <span className="font-semibold text-right">{user.prenom} {user.nom}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-muted-foreground">Email</span>
                <span className="text-right">{user.email}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-muted-foreground">Type d'abonnement</span>
                <span className="font-semibold">{plan.label}</span>
              </div>
              <div className="flex justify-between gap-4 text-lg pt-3 border-t border-border">
                <span className="font-semibold">Montant à payer</span>
                <span className="font-display text-2xl font-bold text-primary">{plan.montant} TND</span>
              </div>
            </div>

            <div className="rounded-lg border border-border bg-muted/30 p-4 mb-8 space-y-2">
              <div className="flex items-center gap-2 font-medium">
                <ShieldCheck className="w-4 h-4 text-primary" />
                Paymee sandbox
              </div>
              <p className="text-sm text-muted-foreground">
                Au clic sur "Payer abonnement", le backend crée le paiement Paymee puis vous redirige automatiquement vers la page de paiement.
              </p>
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <CreditCard className="w-4 h-4" />
                Description: abonnement salle
              </div>
            </div>

            <div className="flex gap-4">
              <Button variant="outline" asChild className="flex-1">
                <Link to="/tarifs">Annuler</Link>
              </Button>
              <Button onClick={handlePayerAbonnement} className="btn-primary-glow flex-1" disabled={isPaying}>
                {isPaying ? "Redirection..." : "Payer abonnement"}
              </Button>
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default PaiementAbonnementPage;
