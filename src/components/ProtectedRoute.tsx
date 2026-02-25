import { Navigate, useLocation } from "react-router-dom";
import { useAuth, type UserRole } from "@/contexts/AuthContext";

interface ProtectedRouteProps {
  children: React.ReactNode;
  requiredRole?: UserRole;
  /** Accès si le rôle de l'utilisateur est dans la liste (ex. admin ou coach pour la page scanner) */
  allowedRoles?: UserRole[];
  requireAuth?: boolean;
  blockAdmin?: boolean; // Empêche les admins d'accéder à la page
}

const ProtectedRoute = ({ children, requiredRole, allowedRoles, requireAuth, blockAdmin }: ProtectedRouteProps) => {
  const { user, isLoading, isAdmin, isMembreActif } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-pulse text-muted-foreground">Chargement...</div>
      </div>
    );
  }

  // Bloquer les admins si blockAdmin est true
  if (blockAdmin && isAdmin) {
    return <Navigate to="/admin" replace />;
  }

  // Si blockAdmin est défini mais pas requireAuth, permettre l'accès aux non connectés
  // (utilisé pour la page d'inscription qui doit être accessible aux non connectés mais pas aux admins)
  if (blockAdmin && !user) {
    return <>{children}</>;
  }

  // Si requireAuth est défini et qu'il n'y a pas d'utilisateur, rediriger vers login
  if (requireAuth && !user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Si requiredRole ou allowedRoles est défini et qu'il n'y a pas d'utilisateur, rediriger vers login
  if ((requiredRole || (allowedRoles && allowedRoles.length > 0)) && !user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (requireAuth) {
    return <>{children}</>;
  }

  // allowedRoles : accès si user.role est dans la liste
  if (allowedRoles && allowedRoles.length > 0) {
    if (!allowedRoles.includes(user.role)) {
      return <Navigate to="/" replace />;
    }
    return <>{children}</>;
  }

  if (requiredRole && user.role !== requiredRole) {
    if (requiredRole === "admin") {
      return <Navigate to="/espace-membre" replace />;
    }
    if (requiredRole === "membre") {
      return <Navigate to="/admin" replace />;
    }
    if (requiredRole === "coach") {
      return <Navigate to="/" replace />;
    }
  }

  // Membre : accès à l'espace membre uniquement si statut ACTIF
  if (requiredRole === "membre" && user.role === "membre" && !isMembreActif) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
};

export default ProtectedRoute;
