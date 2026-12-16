import mongoose, { Schema, Document, Model } from "mongoose";

export interface ICollaborationHistory extends Document {
  id: string;
  roomId: string;
  userId: string; // References PostgreSQL User.id
  username: string;
  action:
    | "ROOM_CREATED"
    | "USER_JOINED"
    | "USER_LEFT"
    | "LANGUAGE_CHANGED"
    | "PROBLEM_CHANGED"
    | "CODE_RUN"
    | "CODE_SUBMITTED"
    | "AI_ASSIST"
    | "SNAPSHOT_RESTORED";
  metadata?: Record<string, any>;
  timestamp: Date;
}

const CollaborationHistorySchema = new Schema<ICollaborationHistory>(
  {
    roomId: { type: String, required: true },
    userId: { type: String, required: true },
    username: { type: String, required: true },
    action: {
      type: String,
      enum: [
        "ROOM_CREATED",
        "USER_JOINED",
        "USER_LEFT",
        "LANGUAGE_CHANGED",
        "PROBLEM_CHANGED",
        "CODE_RUN",
        "CODE_SUBMITTED",
        "AI_ASSIST",
        "SNAPSHOT_RESTORED",
      ],
      required: true,
    },
    metadata: { type: Schema.Types.Mixed, default: {} },
    timestamp: { type: Date, default: Date.now },
  },
  { timestamps: false },
);

CollaborationHistorySchema.index({ roomId: 1, timestamp: -1 });

CollaborationHistorySchema.set("toJSON", {
  virtuals: true,
  transform: (_doc, ret: Record<string, any>) => {
    ret.id = ret._id.toString();
    delete ret.__v;
    return ret;
  },
});

export const CollaborationHistory: Model<ICollaborationHistory> =
  mongoose.models.CollaborationHistory ||
  mongoose.model<ICollaborationHistory>("CollaborationHistory", CollaborationHistorySchema);
