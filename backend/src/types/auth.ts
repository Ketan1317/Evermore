export interface AuthenticatedUser {
  id: string;
  email: string;
  username?: string;
  name: string | null;
  avatarUrl: string | null;
}

export interface JwtPayload {
  userId: string;
  email: string;
}

export interface OAuthProfile {
  provider: "GOOGLE" | "GITHUB";
  providerAccountId: string;
  email: string;
  name?: string;
  avatarUrl?: string;
}

export interface AuthTokens {
  accessToken: string;
}