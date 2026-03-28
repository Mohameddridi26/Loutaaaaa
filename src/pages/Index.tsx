import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import Navbar from "@/components/Navbar";
import Hero from "@/components/Hero";
import Footer from "@/components/Footer";
import { MapPin, Phone, Mail, Clock } from "lucide-react";

const FITZONE_COORDO = {
  nom: "Fit Zone",
  adresse: "123 Avenue du Sport, 75015 Paris",
  ville: "Paris, France",
  telephone: "+33 1 23 45 67 89",
  email: "contact@fitzone.com",
  horaires: "Lun–Ven 6h–22h, Sam–Dim 8h–20h",
  googleMapsEmbedUrl:
    "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d2624.991625698773!2d2.3522!3d48.8566!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x47e66e1f06e2b70f%3A0x40b82c3688c9460!2sParis%2C%20France!5e0!3m2!1sfr!2sfr!4v1635789012345!5m2!1sfr!2sfr",
  googleMapsLink: "https://www.google.com/maps/search/?api=1&query=123+Avenue+du+Sport+75015+Paris+France",
};

const Index = () => {
  const location = useLocation();

  useEffect(() => {
    if (location.hash !== "#a-propos") return;
    const el = document.getElementById("a-propos");
    if (!el) return;
    const t = setTimeout(() => {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 100);
    return () => clearTimeout(t);
  }, [location.pathname, location.hash]);

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <Hero />
      {/* À propos de nous + coordonnées Fit Zone + carte */}
      <section id="a-propos" className="relative py-24 scroll-mt-24 bg-card/40 border-y border-border overflow-hidden">
        <div className="absolute inset-0 bg-mesh opacity-30 pointer-events-none" aria-hidden />
        <div className="container mx-auto px-4 lg:px-8 relative">
          <div className="max-w-4xl mx-auto text-center mb-16 animate-fade-in-up">
            <h2 className="font-display text-3xl md:text-5xl font-bold mb-5 tracking-tight">
              À propos de <span className="text-primary">Fit Zone</span>
            </h2>
            <p className="text-muted-foreground text-lg max-w-2xl mx-auto leading-relaxed">
              Fit Zone est une salle de sport moderne pensée pour tous les niveaux.
              Notre mission est de vous offrir un encadrement sérieux, des équipements performants
              et une ambiance motivante pour transformer vos objectifs en résultats durables.
            </p>
          </div>
          <div className="grid lg:grid-cols-2 gap-12 items-start">
            <div className="space-y-6 p-6 rounded-2xl bg-card/50 border border-border/50 backdrop-blur-sm card-hover-lift animate-fade-in-up delay-200">
              <h3 className="font-display text-2xl font-bold">{FITZONE_COORDO.nom}</h3>
              <p className="text-muted-foreground leading-relaxed">
                Cours collectifs, coaching personnalisé et suivi progressif: tout est réuni pour vous aider
                à gagner en force, en endurance et en confiance.
              </p>
              <ul className="space-y-4">
                <li className="flex items-start gap-3">
                  <MapPin className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                  <span className="text-muted-foreground">
                    {FITZONE_COORDO.adresse}
                    <br />
                    {FITZONE_COORDO.ville}
                  </span>
                </li>
                <li className="flex items-center gap-3">
                  <Phone className="w-5 h-5 text-primary shrink-0" />
                  <a href={`tel:${FITZONE_COORDO.telephone.replace(/\s/g, "")}`} className="text-muted-foreground hover:text-primary transition-colors">
                    {FITZONE_COORDO.telephone}
                  </a>
                </li>
                <li className="flex items-center gap-3">
                  <Mail className="w-5 h-5 text-primary shrink-0" />
                  <a href={`mailto:${FITZONE_COORDO.email}`} className="text-muted-foreground hover:text-primary transition-colors">
                    {FITZONE_COORDO.email}
                  </a>
                </li>
                <li className="flex items-center gap-3">
                  <Clock className="w-5 h-5 text-primary shrink-0" />
                  <span className="text-muted-foreground">{FITZONE_COORDO.horaires}</span>
                </li>
              </ul>
              <a
                href={FITZONE_COORDO.googleMapsLink}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-primary hover:underline font-medium"
              >
                <MapPin className="w-4 h-4" />
                Voir sur Google Maps
              </a>
            </div>
            <div className="rounded-2xl overflow-hidden border border-border bg-muted/30 aspect-video min-h-[280px] shadow-lg card-hover-lift animate-fade-in-up delay-300">
              <iframe
                title="Localisation Fit Zone sur Google Maps"
                src={FITZONE_COORDO.googleMapsEmbedUrl}
                width="100%"
                height="100%"
                style={{ border: 0, minHeight: 280 }}
                allowFullScreen
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                className="w-full h-full min-h-[280px]"
              />
            </div>
          </div>
        </div>
      </section>
      <Footer />
    </div>
  );
};

export default Index;
