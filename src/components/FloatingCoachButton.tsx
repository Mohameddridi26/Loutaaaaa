import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Bot, Clock3, List, Maximize2, MessageSquarePlus, Minimize2, Send, Sparkles, Trash2, User, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useAuth } from "@/contexts/AuthContext";
import { api } from "@/lib/api";
import {
  buildCoachChatMessageId,
  CoachChatMessage,
  CoachChatConversation,
  createCoachChatConversation,
  loadCoachChatState,
  saveCoachChatState,
} from "@/lib/coachChatStorage";
import { cn } from "@/lib/utils";

const WELCOME_MESSAGE = "Bonjour ! Je suis ton coach IA. Pose-moi une question sur l’entraînement, le sport ou la progression, et je t’aide en direct.";

type CoachQuota = {
  limit: number;
  used: number;
  remaining: number;
  windowHours: number;
};

const FloatingCoachButton = () => {
  const { isMembreActif, user } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [isVisible, setIsVisible] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isCoachEligible, setIsCoachEligible] = useState(false);
  const [abonnementType, setAbonnementType] = useState<string | null>(null);
  const [coachQuota, setCoachQuota] = useState<CoachQuota | null>(null);
  const [isQuotaLoading, setIsQuotaLoading] = useState(false);
  const [chats, setChats] = useState<CoachChatConversation[]>([]);
  const [currentChatId, setCurrentChatId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [isHydrated, setIsHydrated] = useState(false);
  const [hydratedForUserId, setHydratedForUserId] = useState<string | null>(null);
  const [isSeeding, setIsSeeding] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const messagesScrollRef = useRef<HTMLDivElement>(null);
  const shouldScrollToBottomRef = useRef(false);

  const isTrimestriel = useMemo(
    () => String(abonnementType || "").toLowerCase() === "trimestriel",
    [abonnementType]
  );

  const fetchEligibility = useCallback(async () => {
    if (!isMembreActif || !user?.id) {
      setIsCoachEligible(false);
      setAbonnementType(null);
      setCoachQuota(null);
      return;
    }

    setIsQuotaLoading(true);
    try {
      const res = await api.get<{
        success: boolean;
        eligible?: boolean;
        typeAbonnement?: string | null;
        quota?: CoachQuota | null;
      }>("/api/coach-ia/eligibilite");
      setIsCoachEligible(Boolean(res.success && res.eligible));
      setAbonnementType(res.typeAbonnement ?? null);
      setCoachQuota(res.quota ?? null);
    } catch {
      setIsCoachEligible(false);
      setAbonnementType(null);
      setCoachQuota(null);
    } finally {
      setIsQuotaLoading(false);
    }
  }, [isMembreActif, user?.id]);

  useEffect(() => {
    void fetchEligibility();
  }, [fetchEligibility]);

  const storageUserId = useMemo(() => String(user?.id || "guest"), [user?.id]);

  const activeChat = chats.find((chat) => chat.id === currentChatId) ?? chats[0] ?? null;
  const activeMessages = activeChat?.messages ?? [];

  const syncSessions = useCallback(
    (updater: (current: CoachChatConversation[]) => CoachChatConversation[]) => {
      setChats((current) => updater(current));
    },
    []
  );

  const buildSingleConversation = useCallback((sourceChats: CoachChatConversation[]) => {
    const nowIso = new Date().toISOString();
    const mergedMessages = sourceChats
      .flatMap((chat) => chat.messages || [])
      .filter((message) => message && (message.role === "user" || message.role === "assistant") && typeof message.content === "string")
      .map((message) => ({
        id: String(message.id || buildCoachChatMessageId()),
        role: message.role,
        content: String(message.content),
        createdAt: String(message.createdAt || nowIso),
      }))
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

    return {
      id: String(sourceChats[0]?.id || `coach-single-${Date.now()}`),
      title: "Discussion",
      createdAt: String(sourceChats[0]?.createdAt || mergedMessages[0]?.createdAt || nowIso),
      updatedAt: nowIso,
      messages: mergedMessages,
    } satisfies CoachChatConversation;
  }, []);

  const persistState = useCallback(
    (nextChats: CoachChatConversation[], nextCurrentChatId: string | null) => {
      setChats(nextChats);
      setCurrentChatId(nextCurrentChatId);
      saveCoachChatState(storageUserId, { chats: nextChats, currentChatId: nextCurrentChatId });
    },
    [storageUserId]
  );

  const ensureWelcomeSession = useCallback(() => {
    const welcomeMessage: CoachChatMessage = {
      id: buildCoachChatMessageId(),
      role: "assistant",
      content: WELCOME_MESSAGE,
      createdAt: new Date().toISOString(),
    };
    const chat = createCoachChatConversation([welcomeMessage], "Discussion");
    const singleChat = buildSingleConversation([chat]);
    persistState([singleChat], singleChat.id);
  }, [buildSingleConversation, persistState]);

  const hydrateFromBackend = useCallback(async () => {
    setIsSeeding(true);
    try {
      const res = await api.get<{ success: boolean; messages?: Array<{ role: "user" | "assistant"; content: string; createdAt?: string }> }>(
        "/api/coach-ia/history"
      );
      if (res.success && Array.isArray(res.messages) && res.messages.length > 0) {
        const chatMessages: CoachChatMessage[] = res.messages
          .filter((message) => message && (message.role === "user" || message.role === "assistant") && typeof message.content === "string")
          .map((message) => ({
            id: buildCoachChatMessageId(),
            role: message.role,
            content: message.content,
            createdAt: message.createdAt || new Date().toISOString(),
          }));
        const chat = createCoachChatConversation(chatMessages, "Discussion");
        const singleChat = buildSingleConversation([chat]);
        persistState([singleChat], singleChat.id);
        setHydratedForUserId(storageUserId);
        setIsHydrated(true);
        return;
      }
    } catch {
      // Fallback below.
    } finally {
      setIsSeeding(false);
    }

    ensureWelcomeSession();
    setHydratedForUserId(storageUserId);
    setIsHydrated(true);
  }, [buildSingleConversation, ensureWelcomeSession, persistState, storageUserId]);

  useEffect(() => {
    setChats([]);
    setCurrentChatId(null);
    setDraft("");
    setIsHydrated(false);
    setHydratedForUserId(null);
  }, [storageUserId]);

  useEffect(() => {
    if (!isMembreActif || !isCoachEligible) return;

    const stored = loadCoachChatState(storageUserId);
    if (stored.chats.length > 0) {
      const singleChat = buildSingleConversation(stored.chats);
      persistState([singleChat], singleChat.id);
      setHydratedForUserId(storageUserId);
      setIsHydrated(true);
      return;
    }

    void hydrateFromBackend();
  }, [buildSingleConversation, hydrateFromBackend, isMembreActif, isCoachEligible, persistState, storageUserId]);

  useEffect(() => {
    if (!isHydrated || hydratedForUserId !== storageUserId) return;
    saveCoachChatState(storageUserId, { chats, currentChatId });
  }, [chats, currentChatId, hydratedForUserId, isHydrated, storageUserId]);

  useEffect(() => {
    if (!isOpen) return;
    inputRef.current?.focus();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !shouldScrollToBottomRef.current) return;
    const element = messagesScrollRef.current;
    if (!element) return;
    element.scrollTo({ top: element.scrollHeight, behavior: "smooth" });
    shouldScrollToBottomRef.current = false;
  }, [activeMessages.length, isOpen, currentChatId]);

  const openWidget = useCallback(() => {
    setIsVisible(true);
    requestAnimationFrame(() => setIsOpen(true));
  }, []);

  useEffect(() => {
    const handleOpenFromPage = () => {
      openWidget();
    };

    window.addEventListener("coach-ia:open", handleOpenFromPage);
    return () => window.removeEventListener("coach-ia:open", handleOpenFromPage);
  }, [openWidget]);

  const closeWidget = () => {
    setIsOpen(false);
    setIsHistoryOpen(false);
    setIsExpanded(false);
    window.setTimeout(() => setIsVisible(false), 220);
  };

  const patchChat = useCallback((chatId: string, updater: (chat: CoachChatConversation) => CoachChatConversation) => {
    syncSessions((current) => current.map((chat) => (chat.id === chatId ? updater(chat) : chat)));
  }, [syncSessions]);

  const handleNewChat = () => {
    if (activeChat) {
      const resetChat: CoachChatConversation = {
        ...activeChat,
        title: "Discussion",
        updatedAt: new Date().toISOString(),
        messages: [],
      };
      persistState([resetChat], resetChat.id);
      setHydratedForUserId(storageUserId);
      setIsHydrated(true);
    } else {
      ensureWelcomeSession();
      setHydratedForUserId(storageUserId);
      setIsHydrated(true);
    }

    setIsHistoryOpen(false);
    setIsOpen(true);
    shouldScrollToBottomRef.current = true;
  };

  const handleSelectChat = (chatId: string) => {
    setCurrentChatId(chatId);
    saveCoachChatState(storageUserId, { chats, currentChatId: chatId });
    setIsHistoryOpen(false);
    setIsOpen(true);
  };

  const handleDeleteChat = async (chatId: string) => {
    const chatToDelete = chats.find((chat) => chat.id === chatId);
    if (!chatToDelete) return;

    const chatLabel = chatToDelete.title || "ce chat";
    if (!window.confirm(`Supprimer \"${chatLabel}\" ?`)) {
      return;
    }

    try {
      await api.delete("/api/coach-ia/history");
    } catch (error) {
      console.warn("Coach chat clear history failed:", error);
    }

    ensureWelcomeSession();
    setHydratedForUserId(storageUserId);
    setIsHydrated(true);
    setIsHistoryOpen(false);
    setIsOpen(true);
    shouldScrollToBottomRef.current = true;
  };

  const handleSend = async () => {
    const text = draft.trim();
    if (!text || isSending || !activeChat) return;

    const chatId = activeChat.id;
    const userMessage: CoachChatMessage = {
      id: buildCoachChatMessageId(),
      role: "user",
      content: text,
      createdAt: new Date().toISOString(),
    };
    const nextMessages = [...activeMessages, userMessage];

    setDraft("");
    setIsSending(true);
    shouldScrollToBottomRef.current = true;

    patchChat(chatId, (chat) => ({
      ...chat,
      title: "Discussion",
      updatedAt: new Date().toISOString(),
      messages: nextMessages,
    }));

    try {
      const response = await api.post<{ success: boolean; reply?: string; message?: string; quota?: CoachQuota | null }>("/api/coach-ia/chat", {
        messages: nextMessages.map((message) => ({ role: message.role, content: message.content })),
      });

      const assistantMessage: CoachChatMessage = {
        id: buildCoachChatMessageId(),
        role: "assistant",
        content: response.reply || "Je n’ai pas pu générer de réponse pour le moment.",
        createdAt: new Date().toISOString(),
      };

      patchChat(chatId, (chat) => ({
        ...chat,
        updatedAt: new Date().toISOString(),
        messages: [...chat.messages, assistantMessage],
      }));
      if (response.quota !== undefined) {
        setCoachQuota(response.quota ?? null);
      } else if (isTrimestriel) {
        void fetchEligibility();
      }
      shouldScrollToBottomRef.current = true;
    } catch (error) {
      const requestError = error as { data?: { quota?: CoachQuota | null } };
      if (requestError?.data?.quota !== undefined) {
        setCoachQuota(requestError.data.quota ?? null);
      }
      const assistantMessage: CoachChatMessage = {
        id: buildCoachChatMessageId(),
        role: "assistant",
        content: "Service indisponible pour le moment. Réessaie dans quelques instants.",
        createdAt: new Date().toISOString(),
      };
      patchChat(chatId, (chat) => ({
        ...chat,
        updatedAt: new Date().toISOString(),
        messages: [...chat.messages, assistantMessage],
      }));
      shouldScrollToBottomRef.current = true;
      console.error("Coach chat send error:", error);
    } finally {
      setIsSending(false);
    }
  };

  const renderAvatar = (role: CoachChatMessage["role"]) => (
    <div
      className={cn(
        "flex h-7 w-7 shrink-0 items-center justify-center rounded-full border",
        role === "assistant"
          ? "border-primary/20 bg-primary/15 text-primary"
          : "border-primary/30 bg-primary text-primary-foreground"
      )}
    >
      {role === "assistant" ? <Bot className="h-3.5 w-3.5" /> : <User className="h-3.5 w-3.5" />}
    </div>
  );

  const widgetClassName = cn(
    "pointer-events-auto rounded-3xl border border-border/70 bg-card/95 shadow-2xl shadow-black/30 backdrop-blur-xl transition-all duration-300 ease-out overflow-hidden",
    isExpanded ? "h-[min(82vh,760px)] w-[calc(100vw-1rem)] sm:w-[760px] lg:w-[860px]" : "w-[calc(100vw-1.5rem)] sm:w-[360px]",
    isOpen ? "opacity-100 translate-y-0 scale-100" : "pointer-events-none opacity-0 translate-y-5 scale-95"
  );
  const messagesHeightClass = isExpanded ? "h-[min(62vh,620px)]" : "h-[340px] sm:h-[360px]";

  // Ne pas afficher le Coach IA si le membre n'a pas un abonnement Trimestriel ou Annuel.
  if (!isCoachEligible) {
    return null;
  }

  return (
    <>
      <Sheet open={isHistoryOpen} onOpenChange={setIsHistoryOpen}>
        <SheetContent side="right" className="w-[320px] sm:w-[360px] p-0 bg-background/95 backdrop-blur-xl border-border/70">
          <div className="flex h-full flex-col">
            <SheetHeader className="border-b border-border/70 px-4 pb-4 pt-5 text-left">
              <SheetTitle className="flex items-center gap-2 text-base">
                <MessageSquarePlus className="h-4 w-4 text-primary" />
                Mes chats
              </SheetTitle>
              <SheetDescription>Reprends une conversation ou démarre un nouveau chat.</SheetDescription>
            </SheetHeader>

            <div className="border-b border-border/70 px-4 py-3">
              <Button className="w-full justify-start gap-2 rounded-xl" onClick={handleNewChat}>
                <Sparkles className="h-4 w-4" />
                Nouveau chat
              </Button>
            </div>

            <ScrollArea className="flex-1 px-2 py-2">
              <div className="space-y-2 p-2">
                {chats.map((chat) => {
                  const preview = chat.messages.find((message) => message.role === "user")?.content || chat.messages[0]?.content || "Nouvelle conversation";
                  const isActive = chat.id === currentChatId;
                  return (
                    <div
                      key={chat.id}
                      className={cn(
                        "group flex items-start gap-2 rounded-2xl border px-2 py-2 transition-all hover:border-primary/30 hover:bg-muted/60",
                        isActive ? "border-primary/30 bg-primary/10" : "border-border/70 bg-card"
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => handleSelectChat(chat.id)}
                        className="min-w-0 flex-1 rounded-xl px-2 py-1 text-left"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold">{chat.title}</p>
                            <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{preview}</p>
                          </div>
                          <Clock3 className="h-4 w-4 shrink-0 text-muted-foreground/70" />
                        </div>
                      </button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="mt-0.5 h-8 w-8 shrink-0 rounded-xl text-muted-foreground hover:text-destructive"
                        onClick={() => void handleDeleteChat(chat.id)}
                        aria-label="Supprimer ce chat"
                        title="Supprimer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  );
                })}

                {!chats.length && (
                  <div className="rounded-2xl border border-dashed border-border/70 p-4 text-center text-sm text-muted-foreground">
                    Aucun chat enregistré.
                  </div>
                )}
              </div>
            </ScrollArea>
          </div>
        </SheetContent>
      </Sheet>

      <div className="fixed bottom-4 right-4 z-50 flex flex-col items-end gap-3 sm:bottom-6 sm:right-6">
        {isVisible && (
          <div className={widgetClassName}>
            <div className="flex items-center justify-between border-b border-border/70 px-4 py-3">
              <div className="flex min-w-0 items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/15 text-primary">
                  <Bot className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold leading-none">Coach IA</p>
                  <p className="mt-1 truncate text-xs text-muted-foreground">Entraînement, sport, progression</p>
                </div>
              </div>

              <div className="flex items-center gap-1">
                {isTrimestriel && (
                  <TooltipProvider delayDuration={200}>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <div className="mr-1 flex items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2 py-1 text-[11px] font-semibold text-primary">
                          <Clock3 className="h-3.5 w-3.5" />
                          <span>{isQuotaLoading ? "..." : String(coachQuota?.remaining ?? 10)}</span>
                        </div>
                      </TooltipTrigger>
                      <TooltipContent>
                        Prompts restants: {isQuotaLoading ? "..." : `${coachQuota?.remaining ?? 10} / ${coachQuota?.limit ?? 10}`} (24h)
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                )}

                <TooltipProvider delayDuration={200}>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 rounded-xl"
                        onClick={() => setIsHistoryOpen(true)}
                        aria-label="Ouvrir les chats"
                      >
                        <List className="h-4 w-4" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Historique</TooltipContent>
                  </Tooltip>
                </TooltipProvider>

                <TooltipProvider delayDuration={200}>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 rounded-xl"
                        onClick={handleNewChat}
                        aria-label="Réinitialiser la discussion"
                      >
                        <MessageSquarePlus className="h-4 w-4" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Réinitialiser</TooltipContent>
                  </Tooltip>
                </TooltipProvider>

                {activeChat && (
                  <TooltipProvider delayDuration={200}>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 rounded-xl text-muted-foreground hover:text-destructive"
                          onClick={() => void handleDeleteChat(activeChat.id)}
                          aria-label="Supprimer le chat actif"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>Supprimer ce chat</TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                )}

                <TooltipProvider delayDuration={200}>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 rounded-xl"
                        onClick={() => setIsExpanded((value) => !value)}
                        aria-label={isExpanded ? "Réduire la fenêtre" : "Agrandir la fenêtre"}
                      >
                        {isExpanded ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>{isExpanded ? "Réduire" : "Agrandir"}</TooltipContent>
                  </Tooltip>
                </TooltipProvider>

                <TooltipProvider delayDuration={200}>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 rounded-xl"
                        onClick={closeWidget}
                        aria-label="Fermer le chat"
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Fermer</TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              </div>
            </div>

            <div ref={messagesScrollRef} className={cn("overflow-y-auto px-3 py-3", messagesHeightClass)}>
              <div className="space-y-3">
                {activeMessages.map((message) => (
                  <div key={message.id} className={cn("flex items-end gap-2", message.role === "user" ? "justify-end" : "justify-start")}>
                    {message.role === "assistant" && renderAvatar("assistant")}
                    <div
                      className={cn(
                        "max-w-[80%] rounded-2xl px-3.5 py-2.5 text-sm leading-6 shadow-sm animate-in fade-in slide-in-from-bottom-2 duration-200",
                        message.role === "user"
                          ? "rounded-br-md bg-primary text-primary-foreground"
                          : "rounded-bl-md border border-border/70 bg-muted/70 text-foreground"
                      )}
                    >
                      <p className="whitespace-pre-wrap break-words">{message.content}</p>
                      <div
                        className={cn(
                          "mt-1 flex items-center justify-end text-[10px]",
                          message.role === "user" ? "text-primary-foreground/70" : "text-muted-foreground"
                        )}
                      >
                        {new Date(message.createdAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}
                      </div>
                    </div>
                    {message.role === "user" && renderAvatar("user")}
                  </div>
                ))}

                {isSending && (
                  <div className="flex items-end gap-2 justify-start">
                    {renderAvatar("assistant")}
                    <div className="flex items-center gap-1.5 rounded-2xl rounded-bl-md border border-border/70 bg-muted/70 px-3 py-2 shadow-sm">
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted-foreground/80" />
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted-foreground/80" style={{ animationDelay: "0.15s" }} />
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted-foreground/80" style={{ animationDelay: "0.3s" }} />
                    </div>
                  </div>
                )}

                {!activeMessages.length && isHydrated && !isSeeding && (
                  <div className="rounded-2xl border border-dashed border-border/70 px-4 py-6 text-center text-sm text-muted-foreground">
                    Commence une nouvelle conversation.
                  </div>
                )}
              </div>
            </div>

            <div className="border-t border-border/70 bg-card/95 p-3 backdrop-blur-sm">
              <div className="flex items-end gap-2 rounded-2xl border border-border/70 bg-background/80 px-3 py-2 shadow-sm focus-within:ring-1 focus-within:ring-primary/40">
                <Input
                  ref={inputRef}
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      void handleSend();
                    }
                  }}
                  placeholder="Écris un message..."
                  className="h-9 border-0 bg-transparent p-0 text-sm shadow-none focus-visible:ring-0"
                />
                <Button
                  size="icon"
                  className="h-9 w-9 shrink-0 rounded-xl shadow-sm transition-all hover:shadow-md"
                  onClick={() => void handleSend()}
                  disabled={!draft.trim() || isSending}
                  aria-label="Envoyer le message"
                >
                  <Send className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>
        )}

        {!isVisible && (
          <TooltipProvider delayDuration={200}>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  size="icon"
                  className="relative h-14 w-14 rounded-full bg-primary text-primary-foreground shadow-2xl shadow-black/30 transition-transform hover:scale-105"
                  onClick={openWidget}
                  aria-label="Ouvrir le Coach IA"
                >
                  {isTrimestriel && (
                    <span className="absolute -right-1 -top-1 rounded-full bg-background px-1.5 py-0.5 text-[10px] font-bold text-primary border border-primary/35">
                      {isQuotaLoading ? "..." : String(coachQuota?.remaining ?? 10)}
                    </span>
                  )}
                  <Bot className="h-7 w-7" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="left" className="font-medium">
                Coach IA
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        )}
      </div>
    </>
  );
};

export default FloatingCoachButton;
