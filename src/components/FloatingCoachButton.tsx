import { useNavigate, useLocation } from "react-router-dom";
import { Bot } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  TooltipProvider,
} from "@/components/ui/tooltip";
import { useAuth } from "@/contexts/AuthContext";

const FloatingCoachButton = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { isMembreActif } = useAuth();

  if (!isMembreActif) return null;

  const isAlreadyOnCoachIa = location.pathname === "/espace-membre/coach-ia" || (location.pathname.startsWith("/espace-membre") && location.pathname.endsWith("coach-ia"));
  if (isAlreadyOnCoachIa) return null;

  return (
    <TooltipProvider delayDuration={300}>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            size="icon"
            className="fixed bottom-6 right-6 z-40 h-14 w-14 rounded-full shadow-lg bg-primary hover:bg-primary/90 text-primary-foreground transition-transform hover:scale-110"
            onClick={() => navigate("/espace-membre/coach-ia")}
            aria-label="Ouvrir le Coach IA"
          >
            <Bot className="w-7 h-7" />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="left" className="font-medium">
          Coach IA
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
};

export default FloatingCoachButton;
