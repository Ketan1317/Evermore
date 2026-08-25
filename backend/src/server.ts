import "dotenv/config";

import express from "express";
import cors from "cors";
import passport from "./config/passport.js";
import authRouter from "./routes/auth.routes.js";
import cookieParser from "cookie-parser";

const app = express();

const PORT = process.env.PORT || 3000;

app.use(
  cors({
    origin: "*",
    credentials: true,
  }),
);

app.use(express.json());
app.use(cookieParser());
app.use(express.urlencoded({ extended: true }));

app.use(passport.initialize());

app.get("/health", (_req, res) => {
  res.json({
    status: "ok",
    service: "evermore-backend",
  });
});

app.use("/api/auth", authRouter);

app.listen(PORT, () => {
  console.log(`Evermore server running on port ${PORT}`);
});