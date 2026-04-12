import { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { Dumbbell, LogIn, Sparkles, ShieldCheck, CalendarClock, Eye, EyeOff } from "lucide-react";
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
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const from = (location.state as { from?: { pathname: string } })?.from?.pathname ?? "/";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      const loggedInUser = await login(email, password);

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
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Email ou mot de passe incorrect.";
      toast({
        variant: "destructive",
        title: "Erreur de connexion",
        description: message,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-background page-shell">
      <Navbar />
      <main className="pt-24 pb-20">
        <div className="container mx-auto px-4">
          <div className="max-w-5xl mx-auto grid gap-6 lg:grid-cols-[1.05fr_1.2fr]">
            <aside className="surface-panel p-8 card-hover-lift animate-fade-in-up">
              <div className="w-14 h-14 bg-primary rounded-xl flex items-center justify-center mb-5 shadow-[0_0_24px_hsl(43,73%,47%,0.28)]">
                <Dumbbell className="w-7 h-7 text-primary-foreground" />
              </div>
              <p className="section-kicker mb-2">Connexion sécurisée</p>
              <h1 className="section-title">
                Bienvenue sur <span className="text-gradient-gold">FITZONE</span>
              </h1>
              <p className="section-subtitle mt-3 text-base md:text-lg leading-relaxed">
                Accédez à vos réservations, votre abonnement et toutes les fonctionnalités de votre espace.
              </p>
              <div className="mt-6 rounded-2xl border border-primary/25 bg-primary/5 p-5 space-y-4">
                <p className="text-sm md:text-base text-foreground/90 leading-relaxed">
                  Votre progression, vos séances et vos informations restent centralisées dans un espace moderne,
                  fluide et entièrement sécurisé pour vous accompagner au quotidien.
                </p>
                <div className="space-y-2.5 text-sm text-muted-foreground">
                  <div className="flex items-center gap-2.5">
                    <CalendarClock className="w-4 h-4 text-primary shrink-0" />
                    <span>Réservations et planning accessibles en temps réel.</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <Sparkles className="w-4 h-4 text-primary shrink-0" />
                    <span>Suivi clair de votre abonnement et de votre activité.</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <ShieldCheck className="w-4 h-4 text-primary shrink-0" />
                    <span>Données protégées avec accès personnel sécurisé.</span>
                  </div>
                </div>
              </div>
            </aside>

            <div className="glass-card p-8 md:p-10 shadow-xl animate-fade-in-up" style={{ animationDelay: "120ms" }}>
              <div className="text-center mb-8">
                <h2 className="font-display text-3xl font-bold tracking-tight">Se connecter</h2>
                <p className="text-muted-foreground mt-2 text-sm">
                  Email et mot de passe de votre compte FITZONE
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
                  <div className="relative">
                    <Input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="pr-10"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute inset-y-0 right-0 flex items-center px-3 text-muted-foreground hover:text-foreground"
                      aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <div className="text-right">
                  <Link to="/forgot-password" className="text-xs text-primary hover:underline">
                    Mot de passe oublié ?
                  </Link>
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

              <p className="text-center text-sm text-muted-foreground mt-6">
                Pas encore inscrit?{" "}
                <Link to="/inscription" className="text-primary hover:underline">
                  S'inscrire maintenant
                </Link>
              </p>
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default LoginPage;
