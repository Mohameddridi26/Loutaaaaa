import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Menu, X, Dumbbell, LogIn, LogOut, User, CreditCard, Calendar, FileText, AlertTriangle, Bell, QrCode, Bot, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { useNotifications } from "@/contexts/NotificationsContext";
import SettingsMenu from "@/components/SettingsMenu";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const memberTabLinks = [
  { name: "Mon profil", short: "Profil", href: "/espace-membre/profil", icon: User },
  { name: "Mon abonnement", short: "Abonnement", href: "/espace-membre/abonnement", icon: CreditCard },
  { name: "Coach IA", short: "Coach IA", href: "/espace-membre/coach-ia", icon: Bot },
  { name: "Mes réservations", short: "Réservations", href: "/espace-membre/reservations", icon: Calendar },
  { name: "Mes documents", short: "Documents", href: "/espace-membre/documents", icon: FileText },
  { name: "Signalements", short: "Signaux", href: "/espace-membre/signalements", icon: AlertTriangle },
];

const coachTabLinks = [
  { name: "Profil", short: "Profil", href: "/espace-coach/profil", icon: User },
  { name: "Séances", short: "Séances", href: "/espace-coach/seances", icon: Calendar },
  { name: "Signalements", short: "Signaux", href: "/espace-coach/signalements", icon: AlertTriangle },
];

const Navbar = () => {
  const [isOpen, setIsOpen] = useState(false);
  const location = useLocation();
  const { user, isAdmin, isMembre, isMembreActif, isCoach, logout } = useAuth();
  const { notifications, totalCount, markAsConsulted } = useNotifications();

  const isEspaceMembre = location.pathname.startsWith("/espace-membre");
  const isEspaceCoach = location.pathname.startsWith("/espace-coach");

  // Dans l'espace membre : nav = onglets membre uniquement. Dans l'espace coach : nav = onglets coach uniquement.
  const publicLinks = [
    { name: "Services", href: "/services" },
    { name: "Planning", href: "/planning" },
  ];
  const publicLinksWithAccueilTarifs = [
    { name: "Accueil", href: "/" },
    { name: "À propos", href: "/#a-propos" },
    { name: "Services", href: "/services" },
    { name: "Tarifs", href: "/tarifs" },
  ];

  const planningLink = user && !isCoach ? { name: "Planning", href: "/planning" } : null;
  const adminLinks = isAdmin
    ? [
        { name: "Admin", href: "/admin" },
        { name: "Dashboard", href: "/dashboard" },
        { name: "Abonnements", href: "/abonnements" },
      ]
    : [];
  const scanBadgeLink = (isAdmin || isCoach) ? { name: "Scanner badge", href: "/scan-badge", icon: QrCode } : null;
  const memberLinks = isMembreActif && !isEspaceMembre ? [{ name: "Espace Membre", href: "/espace-membre" }] : [];
  const coachLinks = isCoach && !isEspaceCoach ? [{ name: "Espace Coach", href: "/espace-coach" }] : [];

  const filteredPublicLinks = (isEspaceMembre ? publicLinks : publicLinksWithAccueilTarifs).filter((link) => {
    if (isAdmin && link.href === "/") return false;
    if (isCoach && link.href === "/tarifs") return false;
    // Pour les membres : ne pas afficher Accueil, À propos, Tarifs
    if (isMembre && (link.href === "/" || link.href === "/#a-propos" || link.href === "/tarifs")) return false;
    return true;
  });

  // En espace membre : onglets membre. En espace coach : onglets coach uniquement. Sinon : liens classiques.
  const navLinks = isEspaceMembre && isMembreActif
    ? memberTabLinks
    : isEspaceCoach && isCoach
      ? coachTabLinks
      : [
          ...filteredPublicLinks,
          ...(planningLink && !isEspaceMembre && !isEspaceCoach ? [planningLink] : []),
          ...adminLinks,
          ...(scanBadgeLink ? [scanBadgeLink] : []),
          ...memberLinks,
          ...coachLinks,
        ];

  const isActive = (href: string) => {
    if (href.startsWith("/espace-membre/")) return location.pathname === href || (href === "/espace-membre/profil" && location.pathname === "/espace-membre");
    if (href.startsWith("/espace-coach")) return location.pathname === href || (href === "/espace-coach/profil" && location.pathname === "/espace-coach");
    if (href === "/#a-propos") return location.pathname === "/" && location.hash === "#a-propos";
    return location.pathname === href;
  };

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 bg-background/90 backdrop-blur-xl border-b border-border shadow-[0_4px_20px_hsl(0_0%_0%_/_0.15)]">
      <div className="container mx-auto px-4 lg:px-8">
        <div className="flex items-center justify-between h-20">
          <Link to="/" className="flex items-center gap-3 group">
            <div className="w-11 h-11 bg-primary rounded-xl flex items-center justify-center shadow-[0_0_16px_hsl(43,73%,47%,0.3)] transition-all duration-300 group-hover:shadow-[0_0_24px_hsl(43,73%,47%,0.45)] group-hover:scale-105">
              <Dumbbell className="w-6 h-6 text-primary-foreground" />
            </div>
            <span className="font-display text-2xl font-bold text-foreground tracking-tight">
              FIT<span className="text-primary">ZONE</span>
            </span>
          </Link>

          <div className="hidden md:flex flex-1 justify-center items-center gap-5 mx-4">
            {navLinks.map((link) => {
              const Icon = "icon" in link ? (link.icon as LucideIcon | undefined) : undefined;
              const label = ("short" in link ? link.short : link.name) as string;
              const isAPropos = link.href === "/#a-propos";
              return (
                <Link
                  key={link.name}
                  to={link.href}
                  title={"name" in link ? link.name : undefined}
                  onClick={
                    isAPropos && location.pathname === "/"
                      ? (e) => {
                          e.preventDefault();
                          setIsOpen(false);
                          const el = document.getElementById("a-propos");
                          el?.scrollIntoView({ behavior: "smooth", block: "start" });
                          window.history.pushState(null, "", "/#a-propos");
                        }
                      : isAPropos
                        ? () => setIsOpen(false)
                        : undefined
                  }
                  className={`flex items-center gap-1.5 whitespace-nowrap px-2.5 py-1.5 text-sm font-medium transition-colors duration-200 md:text-base nav-link-underline ${
                    isActive(link.href)
                      ? "text-primary active-underline"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {Icon ? <Icon className="w-4 h-4 shrink-0" /> : null}
                  {label}
                </Link>
              );
            })}
          </div>

          <div className="hidden md:flex items-center gap-3">
            {user ? (
              <>
                {totalCount > 0 && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" className="relative">
                        <Bell className="w-5 h-5" />
                        <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-primary text-[10px] font-bold text-primary-foreground flex items-center justify-center">
                          {totalCount > 9 ? "9+" : totalCount}
                        </span>
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-72">
                      {notifications.map((n) => (
                        <DropdownMenuItem key={n.id} asChild>
                          <Link
                            to={n.href ?? "#"}
                            className="flex flex-col items-start gap-0.5 py-2 cursor-pointer"
                            onClick={() => markAsConsulted(n.id, n.rawCount)}
                          >
                            <span className="font-medium">{n.label}</span>
                            <span className="text-xs text-muted-foreground">{n.count} à consulter</span>
                          </Link>
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
                <span className="text-sm text-muted-foreground flex items-center gap-1">
                  <User className="w-4 h-4" />
                  {user.prenom} ({user.role})
                </span>
                <SettingsMenu />
                <Button variant="outline" size="sm" onClick={logout} asChild>
                  <Link to="/">
                    <LogOut className="w-4 h-4 mr-1" />
                    Déconnexion
                  </Link>
                </Button>
              </>
            ) : (
              <>
                <SettingsMenu />
                <Button className="btn-primary-glow" asChild>
                  <Link to="/login">
                    <LogIn className="w-4 h-4 mr-2" />
                    Connexion
                  </Link>
                </Button>
              </>
            )}
          </div>

          <button
            className="md:hidden text-foreground"
            onClick={() => setIsOpen(!isOpen)}
          >
            {isOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {isOpen && (
        <div className="md:hidden bg-card border-t border-border animate-fade-in">
          <div className="container mx-auto px-4 py-6 space-y-4">
            {navLinks.map((link) => {
              const Icon = "icon" in link ? (link.icon as LucideIcon | undefined) : undefined;
              return (
                <Link
                  key={link.name}
                  to={link.href}
                  className={`flex items-center gap-2 py-2 text-lg font-medium transition-colors ${
                    isActive(link.href)
                      ? "text-primary"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                  onClick={() => setIsOpen(false)}
                >
                  {Icon ? <Icon className="w-4 h-4 shrink-0" /> : null}
                  {link.name}
                </Link>
              );
            })}
            {user ? (
              <div className="pt-4 border-t border-border space-y-2">
                <p className="text-sm text-muted-foreground">{user.prenom} {user.nom} ({user.role})</p>
                <div className="flex gap-2">
                  <SettingsMenu />
                  <Button variant="outline" className="flex-1" onClick={() => { logout(); setIsOpen(false); }} asChild>
                    <Link to="/">
                      <LogOut className="w-4 h-4 mr-2" />
                      Déconnexion
                    </Link>
                  </Button>
                </div>
              </div>
            ) : (
              <div className="pt-4 border-t border-border space-y-2">
                <SettingsMenu />
                <Button className="w-full btn-primary-glow mt-2" asChild>
                  <Link to="/login" onClick={() => setIsOpen(false)}>
                    <LogIn className="w-4 h-4 mr-2" />
                    Connexion
                  </Link>
                </Button>
              </div>
            )}
          </div>
        </div>
      )}
    </nav>
  );
};

export default Navbar;
