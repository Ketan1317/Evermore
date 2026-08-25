import express from "express";
import passport from "../config/passport.js";
import { oauthSuccessController } from "../controllers/auth.js";

const authRouter = express.Router();



authRouter.get(
  "/google",
  passport.authenticate("google", {
    scope: ["profile", "email"],
  }),
);

authRouter.get(
  "/google/callback",
  passport.authenticate("google", {
    session: false,
  }),
  oauthSuccessController,
);


authRouter.get(
  "/github",
  passport.authenticate("github", {
    scope: ["user:email"],
  }),
);

authRouter.get(
  "/github/callback",
  passport.authenticate("github", {
    session: false,
  }),
  oauthSuccessController,
);

export default authRouter;