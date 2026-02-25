import { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { Dumbbell, LogIn } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
const LoginPage = () => {
  const { login } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const from = (location.state as { from?: { pathname: string } })?.from?.pathname ?? "/";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    const loggedInUser = await login(email, password);
    setIsSubmitting(false);

    if (loggedInUser) {
      if (loggedInUser.role === "membre") {
        const statut = loggedInUser.statut_membre ?? null;
        if (statut === "EN_ATTENTE") {
          toast({
            title: "Demande en attente",
            description: "Votre demande est en attente de validation. Vous pourrez accéder à l'espace membre une fois acceptée.",
            variant: "default",
          });
          return;
        }
        if (statut === "REFUSE") {
          toast({
            variant: "destructive",
            title: "Demande refusée",
            description: "Votre demande a été refusée. Contactez l'accueil pour plus d'informations.",
          });
          return;
        }
        toast({ title: "Connexion réussie", description: "Bienvenue sur votre espace membre !" });
        navigate("/espace-membre", { replace: true });
      } else {
        toast({ title: "Connexion réussie", description: "Bienvenue !" });
        if (loggedInUser.role === "admin") {
          navigate(from === "/" || from === "/login" ? "/admin" : from, { replace: true });
        } else if (loggedInUser.role === "coach") {
          navigate("/espace-coach", { replace: true });
        } else {
          navigate(from, { replace: true });
        }
      }
    } else {
      toast({
        variant: "destructive",
        title: "Erreur de connexion",
        description: "Email ou mot de passe incorrect.",
      });
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="pt-24 pb-20">
        <div className="container mx-auto px-4 flex justify-center">
          <div className="glass-card p-10 max-w-md w-full shadow-xl">
            <div className="text-center mb-10">
              <div className="w-20 h-20 bg-primary rounded-2xl flex items-center justify-center mx-auto mb-5 shadow-[0_0_28px_hsl(43,73%,47%,0.25)]">
                <Dumbbell className="w-10 h-10 text-primary-foreground" />
              </div>
              <h1 className="font-display text-3xl font-bold tracking-tight">
                Connexion à <span className="text-gradient-gold">FITZONE</span>
              </h1>
              <p className="text-muted-foreground mt-3 text-sm">
                Accédez à votre espace membre ou administration
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-6">
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="exemple@fitzone.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">Mot de passe</Label>
                <Input
                  id="password"
                  type="password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
              <Button
                type="submit"
                className="w-full btn-primary-glow"
                disabled={isSubmitting}
              >
                <LogIn className="w-4 h-4 mr-2" />
                {isSubmitting ? "Connexion..." : "Se connecter"}
              </Button>
            </form>

            <div className="mt-8 p-5 bg-secondary/50 rounded-2xl border border-border/50">
              <p className="text-xs font-semibold text-muted-foreground mb-2">
                Comptes de test (base de données)
              </p>
              <div className="space-y-1 text-xs text-muted-foreground">
                <p><strong>Admin:</strong> admin@fitzone.com / admin123</p>
                <p>Créez des membres et coaches via l’admin ou l’API.</p>
              </div>
            </div>

            <p className="text-center text-sm text-muted-foreground mt-6">
              Pas encore inscrit ?{" "}
              <Link to="/inscription" className="text-primary hover:underline">
                S'inscrire maintenant
              </Link>
            </p>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default LoginPage;
