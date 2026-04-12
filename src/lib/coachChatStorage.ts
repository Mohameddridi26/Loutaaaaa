export type CoachChatRole = "user" | "assistant";

export interface CoachChatMessage {
  id: string;
  role: CoachChatRole;
  content: string;
  createdAt: string;
}

export interface CoachChatConversation {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: CoachChatMessage[];
}

export interface CoachChatState {
  chats: CoachChatConversation[];
  currentChatId: string | null;
}

const STORAGE_PREFIX = "fitzone_coach_chat";

const nowIso = () => new Date().toISOString();

const buildKey = (userId: string) => `${STORAGE_PREFIX}_${userId}`;

export const buildCoachChatMessageId = () =>
  `coach-msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

export const buildCoachChatSessionId = () =>
  `coach-chat-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

export const getDefaultCoachChatTitle = (messages: CoachChatMessage[]) => {
  const firstUser = messages.find((message) => message.role === "user");
  const source = firstUser?.content?.trim() || messages.find((message) => message.role === "assistant")?.content?.trim() || "Nouvelle conversation";
  return source.length > 28 ? `${source.slice(0, 28)}…` : source;
};

export const createCoachChatConversation = (messages: CoachChatMessage[] = [], title?: string): CoachChatConversation => {
  const timestamp = nowIso();
  return {
    id: buildCoachChatSessionId(),
    title: title || getDefaultCoachChatTitle(messages),
    createdAt: timestamp,
    updatedAt: timestamp,
    messages,
  };
};

export const loadCoachChatState = (userId: string): CoachChatState => {
  if (typeof window === "undefined") {
    return { chats: [], currentChatId: null };
  }

  const raw = localStorage.getItem(buildKey(userId));
  if (!raw) {
    return { chats: [], currentChatId: null };
  }

  try {
    const parsed = JSON.parse(raw) as CoachChatState;
    if (!parsed || typeof parsed !== "object") {
      return { chats: [], currentChatId: null };
    }

    const legacyChats = Array.isArray((parsed as { sessions?: unknown[] }).sessions)
      ? ((parsed as { sessions: CoachChatConversation[] }).sessions || [])
      : null;

    const sourceChats = Array.isArray((parsed as CoachChatState).chats)
      ? (parsed as CoachChatState).chats
      : legacyChats;

    if (!Array.isArray(sourceChats)) {
      return { chats: [], currentChatId: null };
    }

    const chats = sourceChats
      .filter((chat) => chat && typeof chat.id === "string" && Array.isArray(chat.messages))
      .map((chat) => ({
        id: String((chat as CoachChatConversation).id),
        title: String((chat as CoachChatConversation).title || "Nouvelle conversation"),
        createdAt: String((chat as CoachChatConversation).createdAt || nowIso()),
        updatedAt: String((chat as CoachChatConversation).updatedAt || nowIso()),
        messages: (chat as CoachChatConversation).messages
          .filter((message) => message && (message.role === "user" || message.role === "assistant") && typeof message.content === "string")
          .map((message) => ({
            id: String(message.id || buildCoachChatMessageId()),
            role: message.role,
            content: String(message.content),
            createdAt: String(message.createdAt || nowIso()),
          })),
      }));

    return {
      chats,
      currentChatId:
        typeof (parsed as CoachChatState).currentChatId === "string"
          ? (parsed as CoachChatState).currentChatId
          : typeof (parsed as { activeSessionId?: string }).activeSessionId === "string"
            ? (parsed as { activeSessionId: string }).activeSessionId
            : null,
    };
  } catch {
    return { chats: [], currentChatId: null };
  }
};

export const saveCoachChatState = (userId: string, state: CoachChatState) => {
  if (typeof window === "undefined") return;
  localStorage.setItem(buildKey(userId), JSON.stringify(state));
};

export const clearCoachChatState = (userId: string) => {
  if (typeof window === "undefined") return;
  localStorage.removeItem(buildKey(userId));
};
