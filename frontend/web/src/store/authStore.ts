import { create } from 'zustand';
import { adminSignIn, parseJwt } from '../services/cognito';
import { t } from '../i18n';

export interface AdminUser {
  userId: string;
  email: string;
  name: string;
  role: 'ADMIN';
}

interface AuthState {
  user: AdminUser | null;
  isLoading: boolean;
  error: string | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  loadStoredAuth: () => void;
  clearError: () => void;
}

const TOKEN_KEYS = {
  ID: 'cl_id_token',
  ACCESS: 'cl_access_token',
  REFRESH: 'cl_refresh_token',
};

function mapCognitoError(message: string): string {
  const e = t().login.cognito;
  if (message.includes('NotAuthorizedException') || message.toLowerCase().includes('incorrect')) {
    return e.wrong;
  }
  if (message.includes('UserNotFoundException') || message.includes('User does not exist')) {
    return e.noUser;
  }
  if (message.includes('UserNotConfirmedException')) return e.unconfirmed;
  if (message.includes('PasswordResetRequiredException')) return e.reset;
  if (message.includes('TooManyRequestsException')) return e.tooMany;
  if (message === ADMIN_ONLY) return e.adminOnly;
  return message || e.unknown;
}

const ADMIN_ONLY = 'Admin access required';

function getUserFromToken(idToken: string): AdminUser | null {
  try {
    const claims = parseJwt(idToken);
    const groups = (claims['cognito:groups'] as string[]) || [];
    if (!groups.includes('ADMIN')) return null;
    return {
      userId: claims.sub as string,
      email: claims.email as string,
      name: (claims.name as string) || (claims.email as string).split('@')[0],
      role: 'ADMIN',
    };
  } catch {
    return null;
  }
}

// Restore the session before the first render, so reloading a page keeps you on it
// instead of bouncing through the sign-in page to the Board.
function storedUser(): AdminUser | null {
  try {
    const idToken = sessionStorage.getItem(TOKEN_KEYS.ID);
    return idToken ? getUserFromToken(idToken) : null;
  } catch {
    return null;
  }
}

export const useAuthStore = create<AuthState>((set) => ({
  user: storedUser(),
  isLoading: false,
  error: null,

  login: async (email: string, password: string) => {
    set({ isLoading: true, error: null });
    try {
      const tokens = await adminSignIn(email, password);
      const user = getUserFromToken(tokens.IdToken);
      if (!user) {
        throw new Error(ADMIN_ONLY);
      }
      sessionStorage.setItem(TOKEN_KEYS.ID, tokens.IdToken);
      sessionStorage.setItem(TOKEN_KEYS.ACCESS, tokens.AccessToken);
      sessionStorage.setItem(TOKEN_KEYS.REFRESH, tokens.RefreshToken);
      set({ user, isLoading: false, error: null });
    } catch (err) {
      const msg = err instanceof Error ? mapCognitoError(err.message) : t().login.cognito.unknown;
      set({ isLoading: false, error: msg });
      throw new Error(msg);
    }
  },

  logout: () => {
    sessionStorage.removeItem(TOKEN_KEYS.ID);
    sessionStorage.removeItem(TOKEN_KEYS.ACCESS);
    sessionStorage.removeItem(TOKEN_KEYS.REFRESH);
    set({ user: null, error: null });
  },

  loadStoredAuth: () => {
    const idToken = sessionStorage.getItem(TOKEN_KEYS.ID);
    if (!idToken) return;
    const user = getUserFromToken(idToken);
    if (user) {
      set({ user });
    } else {
      sessionStorage.removeItem(TOKEN_KEYS.ID);
      sessionStorage.removeItem(TOKEN_KEYS.ACCESS);
      sessionStorage.removeItem(TOKEN_KEYS.REFRESH);
    }
  },

  clearError: () => set({ error: null }),
}));
