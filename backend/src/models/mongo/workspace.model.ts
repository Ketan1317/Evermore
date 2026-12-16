import mongoose, { Schema, Document, Model } from "mongoose";

export interface IWorkspaceMember {
  userId: string; // References PostgreSQL User.id
  role: "OWNER" | "MEMBER";
  joinedAt: Date;
  leftAt?: Date | null;
}

export interface IWorkspaceRoom extends Document {
  id: string;
  name: string;
  roomCode: string;
  type: "COLLABORATIVE" | "BATTLE";
  creatorId: string; // References PostgreSQL User.id
  problemId?: string | null; // References PostgreSQL Problem.id
  language: string;
  codeSnapshot: string;
  whiteboardSnapshot?: unknown;
  whiteboardRevision?: number;
  deletedAt?: Date | null;
  cleanupCompletedAt?: Date | null;
  members: IWorkspaceMember[];
  createdAt: Date;
  updatedAt: Date;
}

const WorkspaceMemberSchema = new Schema<IWorkspaceMember>(
  {
    userId: { type: String, required: true },
    role: { type: String, enum: ["OWNER", "MEMBER"], default: "MEMBER" },
    joinedAt: { type: Date, default: Date.now },
    leftAt: { type: Date, default: null },
  },
  { _id: false },
);

const WorkspaceRoomSchema = new Schema<IWorkspaceRoom>(
  {
    name: { type: String, required: true },
    roomCode: { type: String, required: true, unique: true },
    type: { type: String, enum: ["COLLABORATIVE", "BATTLE"], default: "COLLABORATIVE" },
    creatorId: { type: String, required: true },
    problemId: { type: String },
    language: { type: String, default: "javascript" },
    codeSnapshot: { type: String, default: "" },
    whiteboardSnapshot: { type: Schema.Types.Mixed, default: null },
    whiteboardRevision: { type: Number, default: 0 },
    deletedAt: { type: Date, default: null },
    cleanupCompletedAt: { type: Date, default: null },
    members: { type: [WorkspaceMemberSchema], default: [] },
  },
  { timestamps: true },
);

WorkspaceRoomSchema.index({ creatorId: 1 });
WorkspaceRoomSchema.index({ "members.userId": 1 });

WorkspaceRoomSchema.set("toJSON", {
  virtuals: true,
  transform: (_doc, ret: Record<string, any>) => {
    ret.id = ret._id.toString();
    delete ret.__v;
    return ret;
  },
});
WorkspaceRoomSchema.set("toObject", {
  virtuals: true,
  transform: (_doc, ret: Record<string, any>) => {
    ret.id = ret._id.toString();
    delete ret.__v;
    return ret;
  },
});

export const WorkspaceRoom: Model<IWorkspaceRoom> =
  mongoose.models.WorkspaceRoom || mongoose.model<IWorkspaceRoom>("WorkspaceRoom", WorkspaceRoomSchema);

// Backward-compatible alias
export const Room = WorkspaceRoom;
export type IRoom = IWorkspaceRoom;
export type IRoomMember = IWorkspaceMember;
