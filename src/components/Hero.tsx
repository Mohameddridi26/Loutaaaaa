import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Instagram, Youtube, Calendar, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { api } from "@/lib/api";
import heroImage from "@/assets/hero-gym.jpg";

interface HomeStats {
  membresActifs: number;
  coachesExperts: number;
  coursSemaine: number;
}

const Hero = () => {
  const { isAuthenticated, isMembreActif, isAdmin } = useAuth();
  const [stats, setStats] = useState<HomeStats>({
    membresActifs: 0,
    coachesExperts: 0,
    coursSemaine: 0,
  });

  useEffect(() => {
    let cancelled = false;
    const fetchStats = async () => {
      try {
        const response = await api.get<{ stats?: Partial<HomeStats> }>("/api/users/public-stats");
        if (!cancelled && response.success && response.stats) {
          setStats({
            membresActifs: Number(response.stats.membresActifs ?? 0),
            coachesExperts: Number(response.stats.coachesExperts ?? 0),
            coursSemaine: Number(response.stats.coursSemaine ?? 0),
          });
        }
      } catch {
        if (!cancelled) {
          setStats({ membresActifs: 0, coachesExperts: 0, coursSemaine: 0 });
        }
      }
    };

    fetchStats();
    return () => {
      cancelled = true;
    };
  }, []);

  const formatCount = (value: number) => `${value}+`;

  return (
    <section id="accueil" className="relative min-h-screen flex items-center pt-20 overflow-hidden">
      {/* Gradient mesh accent */}
      <div className="absolute inset-0 bg-mesh opacity-60 z-0" />
      {/* Background gradient overlay */}
      <div className="absolute inset-0 bg-gradient-to-r from-background via-background/96 to-transparent z-10" />
      
      {/* Background image */}
      <div 
        className="absolute inset-0 bg-cover bg-center bg-no-repeat scale-105 animate-slow-zoom z-0"
        style={{ backgroundImage: `url(${heroImage})` }}
      />

      {/* Decorative floating orbs */}
      <div className="absolute top-1/4 right-1/4 w-64 h-64 rounded-full bg-primary/5 blur-3xl animate-float z-10 pointer-events-none" />
      <div className="absolute bottom-1/3 right-1/3 w-40 h-40 rounded-full bg-primary/10 blur-2xl animate-float z-10 pointer-events-none" style={{ animationDelay: '-2s' }} />

      <div className="container mx-auto px-4 lg:px-8 relative z-20">
        <div className="grid lg:grid-cols-2 gap-12 items-center">
          {/* Left Content */}
          <div className="space-y-8">
            <div className="space-y-5">
              <h1 className="font-display text-5xl md:text-6xl lg:text-7xl font-bold leading-tight tracking-tight overflow-hidden">
                <span className="inline-block hero-line-1 text-gradient-gold-animate">FITNESS</span>
                <br />
                <span className="inline-block hero-line-2 text-foreground">VOTRE SALLE</span>
                <br />
                <span className="inline-block hero-line-3 text-foreground">DE SPORT</span>
              </h1>
              {/* Animated gold line */}
              <div className="h-1 w-24 rounded-full bg-primary hero-line-bar shadow-[0_0_20px_hsl(43,73%,47%,0.5)]" />
              <p className="text-muted-foreground text-lg max-w-md leading-relaxed hero-line-p">
                Transformez votre corps et votre esprit avec nos programmes personnalisés, 
                des coachs experts et des équipements de pointe.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4 hero-line-btns">
              {isAdmin ? (
                <Button className="btn-primary-glow flex items-center gap-2 text-lg" asChild>
                  <Link to="/admin#dashboard">
                    Dashboard Admin
                    <ArrowRight className="w-5 h-5" />
                  </Link>
                </Button>
              ) : isAuthenticated && isMembreActif ? (
                <Button className="btn-primary-glow flex items-center gap-2 text-lg" asChild>
                  <Link to="/espace-membre">
                    <Sparkles className="w-5 h-5" />
                    Mon Espace Membre
                    <ArrowRight className="w-5 h-5" />
                  </Link>
                </Button>

              ) : (
                <>
                  <Button className="btn-primary-glow flex items-center gap-2 text-lg" asChild>
                    <Link to="/services">
                      Découvrir nos Services
                      <ArrowRight className="w-5 h-5" />
                    </Link>
                  </Button>
                  <Button variant="outline" className="flex items-center gap-2 text-lg" asChild>
                    <Link to="/login">
                      Se connecter
                      <ArrowRight className="w-5 h-5" />
                    </Link>
                  </Button>
                </>
              )}
              
              {/* Social Icons */}
              <div className="flex items-center gap-3 ml-4">
                <a
                  href="https://www.instagram.com/fitzonetn/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-11 h-11 rounded-full border border-border flex items-center justify-center text-muted-foreground hover:text-primary hover:border-primary/60 hover:bg-primary/5 transition-all duration-300 hover:scale-110"
                  title="Suivez-nous sur Instagram"
                  aria-label="Instagram"
                >
                  <Instagram className="w-5 h-5" />
                </a>
                <a
                  href="https://www.youtube.com/@FITZONE-g8m"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-11 h-11 rounded-full border border-border flex items-center justify-center text-muted-foreground hover:text-primary hover:border-primary/60 hover:bg-primary/5 transition-all duration-300 hover:scale-110"
                  title="Suivez-nous sur YouTube"
                  aria-label="YouTube"
                >
                  <Youtube className="w-5 h-5" />
                </a>
              </div>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-3 gap-4 pt-8 border-t border-border/50 hero-line-stats">
              <div className="stat-card">
                <p className="font-display text-3xl md:text-4xl font-bold text-primary">{formatCount(stats.membresActifs)}</p>
                <p className="text-muted-foreground text-sm mt-1">Membres Actifs</p>
              </div>
              <div className="stat-card">
                <p className="font-display text-3xl md:text-4xl font-bold text-primary">{formatCount(stats.coachesExperts)}</p>
                <p className="text-muted-foreground text-sm mt-1">Coachs Experts</p>
              </div>
              <div className="stat-card">
                <p className="font-display text-3xl md:text-4xl font-bold text-primary">{formatCount(stats.coursSemaine)}</p>
                <p className="text-muted-foreground text-sm mt-1">Cours/Semaine</p>
              </div>
            </div>
          </div>

          {/* Right side - empty for background image visibility */}
          <div className="hidden lg:block" />
        </div>
      </div>

      {/* Bottom URL bar */}
      <div className="absolute bottom-8 right-8 z-20 hidden lg:block">
        <p className="text-muted-foreground text-sm tracking-widest">
          WWW.FITZONE.COM
        </p>
      </div>
    </section>
  );
};

export default Hero;
