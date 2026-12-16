import mongoose from "mongoose";

export const connectDB = async (): Promise<typeof mongoose> => {
  if (mongoose.connection.readyState >= 1) return mongoose;
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is required.");
  const connection = await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 10000,
    ...(process.env.NODE_ENV === "production" ? { tls: true } : {}),
  });
  console.log("[MongoDB] Connected.");
  return connection;
};

export const disconnectDB = async (): Promise<void> => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    console.log("[MongoDB] Disconnected.");
  }
};
