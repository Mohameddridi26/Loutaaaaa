  import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  type ReactNode,
} from "react";
import { api, setToken, clearToken, getToken, isTokenExpired } from "@/lib/api";

export type UserRole = "admin" | "membre" | "coach";

export type StatutMembre = "EN_ATTENTE" | "ACTIF" | "REFUSE";

export interface User {
  id: string;
  nom: string;
  prenom: string;
  sexe?: string | null;
  email: string;
  role: UserRole;
  telephone?: string;
  cin?: string;
  statut_membre?: StatutMembre | null;
  numero_membre?: string | null;
  date_of_birth?: string | null;
  profile_photo_path?: string | null;
}

interface RegisterData {
  nom: string;
  prenom: string;
  sexe?: string;
  email: string;
  password: string;
  telephone?: string;
  cin?: string;
  dateOfBirth?: string;
  profilePhotoPath?: string;
}

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<User | null>;
  register: (data: RegisterData) => Promise<User | null>;
  logout: () => void;
  updateProfile: (id: string, data: { nom: string; prenom: string; telephone?: string; cin?: string; profile_photo_path?: string | null }) => Promise<{ success: boolean; message?: string }>;
  isAdmin: boolean;
  isMembre: boolean;
  isCoach: boolean;
  isAuthenticated: boolean;
  statutMembre: StatutMembre | null;
  isMembreActif: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const STORAGE_KEY = "fitzone_auth";

function mapBackendUserToUser(backendUser: {
  id: string;
  nom: string;
  prenom: string;
  sexe?: string | null;
  email: string;
  role: string;
  telephone?: string;
  cin?: string;
  statut_membre?: string | null;
  numero_membre?: string | null;
  date_of_birth?: string | null;
  profile_photo_path?: string | null;
}): User {
  return {
    id: backendUser.id,
    nom: backendUser.nom,
    prenom: backendUser.prenom,
    sexe: backendUser.sexe ?? null,
    email: backendUser.email,
    role: backendUser.role as UserRole,
    telephone: backendUser.telephone,
    cin: backendUser.cin,
    statut_membre: (backendUser.statut_membre as User["statut_membre"]) ?? null,
    numero_membre: backendUser.numero_membre ?? null,
    date_of_birth: backendUser.date_of_birth ?? null,
    profile_photo_path: backendUser.profile_photo_path ?? null,
  };
}

const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const token = getToken();
    if (!token || token.trim() === "") {
      setIsLoading(false);
      return;
    }
    if (isTokenExpired(token)) {
      clearToken();
      localStorage.removeItem(STORAGE_KEY);
      setUser(null);
      setIsLoading(false);
      return;
    }
    const restoreOrRefreshUser = async () => {
      try {
        const data = await api.get<{ success: boolean; user?: Record<string, unknown> }>("/api/auth/me");
        if (data.success && data.user) {
          const userData = mapBackendUserToUser(data.user as Parameters<typeof mapBackendUserToUser>[0]);
          if (userData.role === "membre" && userData.statut_membre === "REFUSE") {
            setUser(null);
            localStorage.removeItem(STORAGE_KEY);
            clearToken();
          } else {
            setUser(userData);
            localStorage.setItem(STORAGE_KEY, JSON.stringify(userData));
          }
        } else {
          setUser(null);
          localStorage.removeItem(STORAGE_KEY);
          clearToken();
        }
      } catch {
        const stored = localStorage.getItem(STORAGE_KEY);
        if (stored) {
          try {
            const parsed = JSON.parse(stored) as User;
            if (parsed.role === "membre" && parsed.statut_membre === "REFUSE") {
              setUser(null);
              localStorage.removeItem(STORAGE_KEY);
              clearToken();
            } else {
              setUser(parsed);
            }
          } catch {
            setUser(null);
            localStorage.removeItem(STORAGE_KEY);
            clearToken();
          }
        } else {
          setUser(null);
          clearToken();
        }
      } finally {
        setIsLoading(false);
      }
    };
    restoreOrRefreshUser();
  }, []);

  useEffect(() => {
    const handleLogout = () => {
      setUser(null);
      localStorage.removeItem(STORAGE_KEY);
    };
    window.addEventListener("auth:logout", handleLogout);
    return () => window.removeEventListener("auth:logout", handleLogout);
  }, []);

  const login = useCallback(async (email: string, password: string): Promise<User | null> => {
    setIsLoading(true);
    try {
      const data = await api.post<{ token: string; user: Record<string, unknown> }>(
        "/api/auth/login",
        { email, password }
      );
      if (data.success && data.token && data.user) {
        const userData = mapBackendUserToUser(data.user as Parameters<typeof mapBackendUserToUser>[0]);
        if (userData.role === "membre" && userData.statut_membre === "REFUSE") {
          return userData;
        }
        setToken(data.token);
        setUser(userData);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(userData));
        return userData;
      }
      return null;
    } catch (err: unknown) {
      const e = err as { data?: { message?: string }; message?: string };
      throw new Error(e?.data?.message ?? e?.message ?? "Erreur de connexion");
    } finally {
      setIsLoading(false);
    }
  }, []);

  const register = useCallback(async (data: RegisterData): Promise<User | null> => {
    setIsLoading(true);
    try {
      const res = await api.post<{ token: string; user: Record<string, unknown> }>(
        "/api/auth/register",
        {
          nom: data.nom,
          prenom: data.prenom,
          sexe: data.sexe,
          email: data.email,
          password: data.password,
          telephone: data.telephone,
          cin: data.cin,
          dateOfBirth: data.dateOfBirth,
          profilePhotoPath: data.profilePhotoPath,
        }
      );
      if (res.success && res.token && res.user) {
        setToken(res.token);
        const userData = mapBackendUserToUser(res.user as Parameters<typeof mapBackendUserToUser>[0]);
        setUser(userData);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(userData));
        return userData;
      }
      return null;
    } catch {
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const logout = useCallback(() => {
    setUser(null);
    localStorage.removeItem(STORAGE_KEY);
    clearToken();
  }, []);

  const updateProfile = useCallback(
    async (
      id: string,
      data: { nom: string; prenom: string; telephone?: string; cin?: string; profile_photo_path?: string | null }
    ): Promise<{ success: boolean; message?: string }> => {
      try {
        const updateData: Record<string, unknown> = {
          nom: data.nom,
          prenom: data.prenom,
          telephone: data.telephone ?? "",
          cin: data.cin ?? "",
        };
        
        if (Object.prototype.hasOwnProperty.call(data, "profile_photo_path")) {
          updateData.profile_photo_path = data.profile_photo_path;
        }
        
        const res = await api.put<{ success: boolean; message?: string }>(`/api/users/${id}`, updateData);
        if (res.success) {
          const me = await api.get<{ success: boolean; user?: Record<string, unknown> }>("/api/auth/me");
          if (me.success && me.user) {
            const userData = mapBackendUserToUser(me.user as Parameters<typeof mapBackendUserToUser>[0]);
            setUser(userData);
            localStorage.setItem(STORAGE_KEY, JSON.stringify(userData));
          }
        }
        return { success: !!res.success, message: res.message };
      } catch (err: unknown) {
        const e = err as { data?: { message?: string }; message?: string };
        return { success: false, message: e?.data?.message ?? e?.message ?? "Impossible de mettre à jour le profil." };
      }
    },
    []
  );

  const value: AuthContextType = {
    user,
    isLoading,
    login,
    register,
    logout,
    updateProfile,
    isAdmin: user?.role === "admin",
    isMembre: user?.role === "membre",
    isCoach: user?.role === "coach",
    isAuthenticated: !!user,
    statutMembre: user?.role === "membre" ? (user.statut_membre ?? null) : null,
    isMembreActif: user?.role === "membre" && user?.statut_membre === "ACTIF",
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};

export { AuthProvider, useAuth };
