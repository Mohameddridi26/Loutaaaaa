import { useEffect } from "react";
import { Link } from "react-router-dom";
import { XCircle } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { clearPendingInscriptionWorkflow } from "@/lib/inscriptionPaymentWorkflow";

const PaymentCancelPage = () => {
  useEffect(() => {
    clearPendingInscriptionWorkflow();
  }, []);

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="pt-24 pb-20">
        <div className="container mx-auto px-4 lg:px-8 max-w-xl text-center">
          <div className="glass-card p-8 md:p-10">
            <XCircle className="w-16 h-16 text-destructive mx-auto mb-4" />
            <h1 className="font-display text-3xl font-bold mb-3">Paiement annulé</h1>
            <p className="text-muted-foreground mb-6">
              Le paiement n'a pas été finalisé. Vous pouvez réessayer quand vous voulez.
            </p>
            <Button asChild variant="outline">
              <Link to="/tarifs">Retour aux tarifs</Link>
            </Button>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default PaymentCancelPage;
