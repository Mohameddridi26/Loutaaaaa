import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { CheckCircle2, Loader2, AlertCircle } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import {
  getPendingInscriptionWorkflow,
  clearPendingInscriptionWorkflow,
} from "@/lib/inscriptionPaymentWorkflow";

type SubmissionState = "processing" | "error" | "no-pending";

const PaymentSuccessPage = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [state, setState] = useState<SubmissionState>("processing");
  const [errorMessage, setErrorMessage] = useState<string>("");
  const pendingWorkflow = useMemo(() => getPendingInscriptionWorkflow(), []);

  useEffect(() => {
    let cancelled = false;

    const submitWorkflow = async () => {
      if (!pendingWorkflow) {
        setState("no-pending");
        return;
      }

      const paymentTokenFromUrl =
        searchParams.get("token") ||
        searchParams.get("payment_token") ||
        searchParams.get("paymee_token");
      const transactionIdFromUrl = searchParams.get("transaction_id");
      const paymentToken = paymentTokenFromUrl || pendingWorkflow.payment.paymeeToken;

      if (!paymentToken) {
        setState("error");
        setErrorMessage("Token de paiement introuvable. Impossible de soumettre automatiquement le dossier.");
        return;
      }

      const maxAttempts = 8;
      for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
        try {
          const result = await api.post<{ success: boolean; message?: string; inscription_id?: string }>(
            "/api/inscription/create",
            {
              payment_token: paymentToken,
              transaction_id: transactionIdFromUrl || pendingWorkflow.payment.transactionId,
              order_id: pendingWorkflow.payment.orderId,
              amount: pendingWorkflow.payment.amount,
              inscription: pendingWorkflow.inscription,
            },
            {
              headers: {
                "Content-Type": "application/json",
              },
            }
          );

          if (cancelled) return;

          if (result.success) {
            clearPendingInscriptionWorkflow();
            navigate("/waiting-approval", {
              replace: true,
              state: {
                inscriptionId: result.inscription_id ?? null,
              },
            });
            return;
          }

          throw new Error(result.message || "Impossible de soumettre le dossier.");
        } catch (err: unknown) {
          const e = err as { status?: number; data?: { message?: string }; message?: string };
          const msg = e?.data?.message || e?.message || "Erreur lors de la soumission du dossier.";
          const shouldRetry = e?.status === 409 && /paiement non confirmé/i.test(msg);

          if (shouldRetry && attempt < maxAttempts - 1) {
            await new Promise((resolve) => setTimeout(resolve, 2000));
            continue;
          }

          if (!cancelled) {
            setState("error");
            setErrorMessage(msg);
          }
          return;
        }
      }
    };

    void submitWorkflow();

    return () => {
      cancelled = true;
    };
  }, [navigate, pendingWorkflow, searchParams]);

  if (state === "processing") {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <main className="pt-24 pb-20">
          <div className="container mx-auto px-4 lg:px-8 max-w-xl text-center">
            <div className="glass-card p-8 md:p-10">
              <Loader2 className="w-16 h-16 text-primary mx-auto mb-4 animate-spin" />
              <h1 className="font-display text-3xl font-bold mb-3">Paiement confirmé</h1>
              <p className="text-muted-foreground mb-2">
                Soumission automatique de votre dossier d'inscription en cours...
              </p>
              <p className="text-sm text-muted-foreground">
                Merci de patienter quelques secondes.
              </p>
            </div>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  if (state === "error") {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <main className="pt-24 pb-20">
          <div className="container mx-auto px-4 lg:px-8 max-w-xl text-center">
            <div className="glass-card p-8 md:p-10">
              <AlertCircle className="w-16 h-16 text-destructive mx-auto mb-4" />
              <h1 className="font-display text-3xl font-bold mb-3">Paiement reçu, action requise</h1>
              <p className="text-muted-foreground mb-6">{errorMessage}</p>
              <div className="flex flex-col sm:flex-row gap-3 justify-center">
                <Button asChild>
                  <Link to="/inscription">Revenir à l'inscription</Link>
                </Button>
                <Button variant="outline" asChild>
                  <Link to="/payment-fail">Annuler</Link>
                </Button>
              </div>
            </div>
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
        <div className="container mx-auto px-4 lg:px-8 max-w-xl text-center">
          <div className="glass-card p-8 md:p-10">
            <CheckCircle2 className="w-16 h-16 text-green-500 mx-auto mb-4" />
            <h1 className="font-display text-3xl font-bold mb-3">Paiement réussi</h1>
            <p className="text-muted-foreground mb-6">
              Votre paiement Paymee a été validé avec succès.
            </p>
            <Button asChild>
              <Link to="/espace-membre">Retour à mon espace</Link>
            </Button>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default PaymentSuccessPage;
