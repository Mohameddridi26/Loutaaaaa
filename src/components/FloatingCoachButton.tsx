import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { Bot, Clock3, List, MessageSquarePlus, Minimize2, Send, Sparkles, User } from "lucide-react";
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
  getDefaultCoachChatTitle,
  loadCoachChatState,
  saveCoachChatState,
} from "@/lib/coachChatStorage";
import { cn } from "@/lib/utils";

const WELCOME_MESSAGE = "Bonjour ! Je suis ton coach IA. Pose-moi une question sur l’entraînement, le sport ou la progression, et je t’aide en direct.";

const FloatingCoachButton = () => {
  const location = useLocation();
  const { isMembreActif, user } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [isVisible, setIsVisible] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [chats, setChats] = useState<CoachChatConversation[]>([]);
  const [currentChatId, setCurrentChatId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [isHydrated, setIsHydrated] = useState(false);
  const [isSeeding, setIsSeeding] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const messagesScrollRef = useRef<HTMLDivElement>(null);
  const shouldScrollToBottomRef = useRef(false);

  const isAlreadyOnCoachIa =
    location.pathname === "/espace-membre/coach-ia" ||
    (location.pathname.startsWith("/espace-membre") && location.pathname.endsWith("coach-ia"));

  const storageUserId = useMemo(() => String(user?.id || "guest"), [user?.id]);

  const activeChat = chats.find((chat) => chat.id === currentChatId) ?? chats[0] ?? null;
  const activeMessages = activeChat?.messages ?? [];

  const syncSessions = useCallback(
    (updater: (current: CoachChatConversation[]) => CoachChatConversation[]) => {
      setChats((current) => updater(current));
    },
    []
  );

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
    const chat = createCoachChatConversation([welcomeMessage], "Nouveau chat");
    persistState([chat], chat.id);
  }, [persistState]);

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
        const chat = createCoachChatConversation(chatMessages, getDefaultCoachChatTitle(chatMessages));
        persistState([chat], chat.id);
        setIsHydrated(true);
        return;
      }
    } catch {
      // Fallback below.
    } finally {
      setIsSeeding(false);
    }

    ensureWelcomeSession();
    setIsHydrated(true);
  }, [ensureWelcomeSession, persistState]);

  useEffect(() => {
    if (!isMembreActif || isAlreadyOnCoachIa) return;

    const stored = loadCoachChatState(storageUserId);
    if (stored.chats.length > 0) {
      setChats(stored.chats);
      setCurrentChatId(stored.currentChatId || stored.chats[0].id);
      setIsHydrated(true);
      return;
    }

    void hydrateFromBackend();
  }, [hydrateFromBackend, isAlreadyOnCoachIa, isMembreActif, storageUserId]);

  useEffect(() => {
    if (!isHydrated) return;
    saveCoachChatState(storageUserId, { chats, currentChatId });
  }, [chats, currentChatId, isHydrated, storageUserId]);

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

  const openWidget = () => {
    setIsVisible(true);
    requestAnimationFrame(() => setIsOpen(true));
  };

  const closeWidget = () => {
    setIsOpen(false);
    setIsHistoryOpen(false);
    window.setTimeout(() => setIsVisible(false), 220);
  };

  const patchChat = useCallback((chatId: string, updater: (chat: CoachChatConversation) => CoachChatConversation) => {
    syncSessions((current) => current.map((chat) => (chat.id === chatId ? updater(chat) : chat)));
  }, [syncSessions]);

  const handleNewChat = () => {
    const chat = createCoachChatConversation([], "Nouveau chat");
    const nextChats = [chat, ...chats];
    setChats(nextChats);
    setCurrentChatId(chat.id);
    saveCoachChatState(storageUserId, { chats: nextChats, currentChatId: chat.id });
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
      title: chat.messages.filter((message) => message.role === "user").length === 0 ? getDefaultCoachChatTitle(nextMessages) : chat.title,
      updatedAt: new Date().toISOString(),
      messages: nextMessages,
    }));

    try {
      const response = await api.post<{ success: boolean; reply?: string; message?: string; quota?: unknown }>("/api/coach-ia/chat", {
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
      shouldScrollToBottomRef.current = true;
    } catch (error) {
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
    "pointer-events-auto w-[calc(100vw-1.5rem)] sm:w-[340px] rounded-3xl border border-border/70 bg-card/95 shadow-2xl shadow-black/30 backdrop-blur-xl transition-all duration-300 ease-out overflow-hidden",
    isOpen ? "opacity-100 translate-y-0 scale-100" : "pointer-events-none opacity-0 translate-y-5 scale-95"
  );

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
                    <button
                      key={chat.id}
                      type="button"
                      onClick={() => handleSelectChat(chat.id)}
                      className={cn(
                        "w-full rounded-2xl border px-3 py-3 text-left transition-all hover:border-primary/30 hover:bg-muted/60",
                        isActive ? "border-primary/30 bg-primary/10" : "border-border/70 bg-card"
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold">{chat.title}</p>
                          <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{preview}</p>
                        </div>
                        <Clock3 className="h-4 w-4 shrink-0 text-muted-foreground/70" />
                      </div>
                    </button>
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
                    <TooltipContent>Chats</TooltipContent>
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
                        aria-label="Nouveau chat"
                      >
                        <MessageSquarePlus className="h-4 w-4" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Nouveau chat</TooltipContent>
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
                        aria-label="Minimiser le chat"
                      >
                        <Minimize2 className="h-4 w-4" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Minimiser</TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              </div>
            </div>

            <div ref={messagesScrollRef} className="h-[340px] overflow-y-auto px-3 py-3 sm:h-[360px]">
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

        {!isVisible && !isAlreadyOnCoachIa && (
          <TooltipProvider delayDuration={200}>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  size="icon"
                  className="h-14 w-14 rounded-full bg-primary text-primary-foreground shadow-2xl shadow-black/30 transition-transform hover:scale-105"
                  onClick={openWidget}
                  aria-label="Ouvrir le Coach IA"
                >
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
