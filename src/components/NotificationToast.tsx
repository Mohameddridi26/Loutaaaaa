import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { useNotifications } from "@/contexts/NotificationsContext";
import { useToast } from "@/hooks/use-toast";
import { Bell } from "lucide-react";

/**
 * Affiche une notification (toast) quand l'utilisateur entre dans son espace (admin, membre, coach)
 * et qu'il y a des actions à traiter.
 */
export const NotificationToast = () => {
  const { notifications, totalCount } = useNotifications();
  const { toast } = useToast();
  const location = useLocation();
  const lastPathRef = useRef<string>("");
  const hasShownRef = useRef(false);

  useEffect(() => {
    const path = location.pathname;
    const isEspaceAdmin = path.startsWith("/admin");
    const isEspaceMembre = path.startsWith("/espace-membre");
    const isEspaceCoach = path.startsWith("/espace-coach");

    if (!isEspaceAdmin && !isEspaceMembre && !isEspaceCoach) {
      hasShownRef.current = false;
      lastPathRef.current = "";
      return;
    }

    const spaceRoot = isEspaceAdmin ? "/admin" : isEspaceMembre ? "/espace-membre" : "/espace-coach";
    const wasInSameSpace = lastPathRef.current.startsWith(spaceRoot);
    lastPathRef.current = path;

    // Ne pas répéter le toast lors de la navigation interne (ex: /espace-membre/profil → /espace-membre/signalements)
    if (wasInSameSpace) return;

    if (totalCount > 0 && !hasShownRef.current) {
      hasShownRef.current = true;
      const message = notifications.length === 1
        ? `${notifications[0].label} (${notifications[0].count})`
        : `Vous avez ${totalCount} nouvelle(s) action(s) à consulter`;
      toast({
        title: (
          <span className="flex items-center gap-2">
            <Bell className="w-4 h-4" />
            Notifications
          </span>
        ),
        description: message,
        duration: 5000,
      });
    }
  }, [location.pathname, totalCount, notifications, toast]);

  return null;
};
