import { Link } from "react-router-dom";
import { Dumbbell, Facebook, Instagram, Youtube, Mail, Phone, MapPin } from "lucide-react";

const Footer = () => {
  return (
    <footer className="bg-card/95 border-t border-border shadow-[0_-4px_24px_hsl(0_0%_0%_/_0.12)]">
      <div className="container mx-auto px-4 lg:px-8 py-16">
        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-12">
          {/* Brand */}
          <div className="space-y-6">
            <Link to="/" className="flex items-center gap-3 group">
              <div className="w-11 h-11 bg-primary rounded-xl flex items-center justify-center transition-transform duration-300 group-hover:scale-105">
                <Dumbbell className="w-6 h-6 text-primary-foreground" />
              </div>
              <span className="font-display text-2xl font-bold tracking-tight">
                FIT<span className="text-primary">ZONE</span>
              </span>
            </Link>
            <p className="text-muted-foreground">
              Votre partenaire fitness pour atteindre vos objectifs. 
              Une salle moderne avec un suivi personnalisé.
            </p>
            <div className="flex gap-3">
              <a
                href="#"
                className="w-11 h-11 rounded-full bg-secondary border border-border flex items-center justify-center text-muted-foreground hover:text-primary hover:bg-primary/10 hover:border-primary/30 transition-all duration-300"
              >
                <Facebook className="w-5 h-5" />
              </a>
              <a
                href="#"
                className="w-11 h-11 rounded-full bg-secondary border border-border flex items-center justify-center text-muted-foreground hover:text-primary hover:bg-primary/10 hover:border-primary/30 transition-all duration-300"
              >
                <Instagram className="w-5 h-5" />
              </a>
              <a
                href="#"
                className="w-11 h-11 rounded-full bg-secondary border border-border flex items-center justify-center text-muted-foreground hover:text-primary hover:bg-primary/10 hover:border-primary/30 transition-all duration-300"
              >
                <Youtube className="w-5 h-5" />
              </a>
            </div>
          </div>

          {/* Quick Links */}
          <div>
            <h4 className="font-display text-lg font-bold mb-6">Liens Rapides</h4>
            <ul className="space-y-3">
              {[
                { name: "Accueil", href: "/" },
                { name: "À propos", href: "/#a-propos" },
                { name: "Services", href: "/services" },
                { name: "Planning", href: "/planning" },
                { name: "Tarifs", href: "/tarifs" },
                { name: "Dashboard", href: "/dashboard" },
              ].map((link) => (
                <li key={link.name}>
                  <Link
                    to={link.href}
                    className="text-muted-foreground hover:text-primary transition-colors duration-200"
                  >
                    {link.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Nos Cours */}
          <div>
            <h4 className="font-display text-lg font-bold mb-6">Nos Cours</h4>
            <ul className="space-y-3">
              {[
                { nom: "Musculation", id: "musculation" },
                { nom: "CrossFit", id: "crossfit" },
                { nom: "Yoga", id: "yoga" },
                { nom: "Zumba", id: "zumba" },
                { nom: "Boxe", id: "boxe" },
                { nom: "Pilates", id: "pilates" },
              ].map((cours) => (
                <li key={cours.id}>
                  <Link
                    to={`/cours/${cours.id}`}
                    className="text-muted-foreground hover:text-primary transition-colors"
                  >
                    {cours.nom}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Contact */}
          <div>
            <h4 className="font-display text-lg font-bold mb-6">Contact</h4>
            <ul className="space-y-4">
              <li className="flex items-start gap-3">
                <MapPin className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                <span className="text-muted-foreground">
                  123 Avenue du Sport<br />75001 Paris, France
                </span>
              </li>
              <li className="flex items-center gap-3">
                <Phone className="w-5 h-5 text-primary" />
                <a href="tel:+33123456789" className="text-muted-foreground hover:text-primary transition-colors">
                  +33 1 23 45 67 89
                </a>
              </li>
              <li className="flex items-center gap-3">
                <Mail className="w-5 h-5 text-primary" />
                <a href="mailto:contact@fitzone.com" className="text-muted-foreground hover:text-primary transition-colors">
                  contact@fitzone.com
                </a>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="mt-12 pt-8 border-t border-border flex flex-col md:flex-row justify-between items-center gap-4">
          <p className="text-muted-foreground text-sm">
            © 2026 FitZone. Tous droits réservés.
          </p>
          <div className="flex gap-6 text-sm">
            <Link to="/politique-confidentialite" className="text-muted-foreground hover:text-primary transition-colors">
              Politique de confidentialité
            </Link>
            <Link to="/conditions-utilisation" className="text-muted-foreground hover:text-primary transition-colors">
              Conditions d'utilisation
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
