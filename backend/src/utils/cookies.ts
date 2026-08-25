import passport from "passport";
import { Strategy as GoogleStrategy } from "passport-google-oauth20";
import { Strategy as GitHubStrategy } from "passport-github2";
import prisma from "../config/prisma";

async function generateUsername(baseName: string): Promise<string> {
  const base =
    baseName
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "")
      .slice(0, 20) || "user";

  let username = base;
  let counter = 1;

  while (await prisma.user.findUnique({ where: { username } })) {
    username = `${base}${counter++}`;
  }

  return username;
}

passport.use(
  new GoogleStrategy(
    {
      clientID: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
      callbackURL: `${process.env.BACKEND_URL}/api/auth/google/callback`,
    },
    async (
      _accessToken: string,
      _unused: unknown,
      profile: any,
      done: (error: Error | null, user?: any) => void,
    ) => {
      try {
        const email = profile.emails?.[0]?.value;

        if (!email) {
          return done(new Error("Google account does not provide an email"));
        }

        const existingAccount = await prisma.oAuthAccount.findUnique({
          where: {
            provider_providerAccountId: {
              provider: "GOOGLE",
              providerAccountId: profile.id,
            },
          },
          include: {
            user: true,
          },
        });

        if (existingAccount) {
          return done(null, existingAccount.user);
        }

        let user = await prisma.user.findUnique({
          where: { email },
        });

        if (!user) {
          const username = await generateUsername(
            profile.displayName || email.split("@")[0] || "user",
          );

          user = await prisma.user.create({
            data: {
              username,
              email,
              name: profile.displayName,
              avatarUrl: profile.photos?.[0]?.value,
            },
          });
        }

        await prisma.oAuthAccount.create({
          data: {
            provider: "GOOGLE",
            providerAccountId: profile.id,
            userId: user.id,
          },
        });

        return done(null, user);
      } catch (error) {
        console.error("Google OAuth error:", error);
        return done(error as Error);
      }
    },
  ),
);

passport.use(
  new GitHubStrategy(
    {
      clientID: process.env.GITHUB_CLIENT_ID!,
      clientSecret: process.env.GITHUB_CLIENT_SECRET!,
      callbackURL: `${process.env.BACKEND_URL}/api/auth/github/callback`,
    },
    async (
      _accessToken: string,
      _unused: unknown,
      profile: any,
      done: (error: Error | null, user?: any) => void,
    ) => {
      try {
        const email = profile.emails?.[0]?.value;

        if (!email) {
          return done(new Error("GitHub account does not provide an email"));
        }

        const existingAccount = await prisma.oAuthAccount.findUnique({
          where: {
            provider_providerAccountId: {
              provider: "GITHUB",
              providerAccountId: profile.id,
            },
          },
          include: {
            user: true,
          },
        });

        if (existingAccount) {
          return done(null, existingAccount.user);
        }

        let user = await prisma.user.findUnique({
          where: { email },
        });

        if (!user) {
          const username = await generateUsername(
            profile.username || profile.displayName || email.split("@")[0],
          );

          user = await prisma.user.create({
            data: {
              username,
              email,
              name: profile.displayName || profile.username || username,
              avatarUrl: profile.photos?.[0]?.value,
            },
          });
        }

        await prisma.oAuthAccount.create({
          data: {
            provider: "GITHUB",
            providerAccountId: profile.id,
            userId: user.id,
          },
        });

        return done(null, user);
      } catch (error) {
        console.error("GitHub OAuth error:", error);
        return done(error as Error);
      }
    },
  ),
);

export default passport;
