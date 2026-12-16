import mongoose, { Schema, Document, Model } from "mongoose";

// --- Yjs Document Snapshot ---
export interface IYjsSnapshot extends Document {
  id: string;
  roomId: string;
  documentState: string; // Base64 encoded Yjs CRDT state binary
  version: number;
  lastModifiedBy?: string; // References PostgreSQL User.id
  createdAt: Date;
  updatedAt: Date;
}

const YjsSnapshotSchema = new Schema<IYjsSnapshot>(
  {
    roomId: { type: String, required: true, unique: true },
    documentState: { type: String, required: true },
    version: { type: Number, default: 1 },
    lastModifiedBy: { type: String },
  },
  { timestamps: true },
);

YjsSnapshotSchema.set("toJSON", {
  virtuals: true,
  transform: (_doc, ret: Record<string, any>) => {
    ret.id = ret._id.toString();
    delete ret.__v;
    return ret;
  },
});

export const YjsSnapshot: Model<IYjsSnapshot> =
  mongoose.models.YjsSnapshot || mongoose.model<IYjsSnapshot>("YjsSnapshot", YjsSnapshotSchema);

// --- Whiteboard / tldraw Snapshot ---
export interface IWhiteboardSnapshot extends Document {
  id: string;
  roomId: string;
  shapes: any; // Serialized tldraw canvas state / records
  schemaVersion: number;
  lastModifiedBy?: string;
  createdAt: Date;
  updatedAt: Date;
}

const WhiteboardSnapshotSchema = new Schema<IWhiteboardSnapshot>(
  {
    roomId: { type: String, required: true, unique: true },
    shapes: { type: Schema.Types.Mixed, required: true },
    schemaVersion: { type: Number, default: 1 },
    lastModifiedBy: { type: String },
  },
  { timestamps: true },
);

WhiteboardSnapshotSchema.set("toJSON", {
  virtuals: true,
  transform: (_doc, ret: Record<string, any>) => {
    ret.id = ret._id.toString();
    delete ret.__v;
    return ret;
  },
});

export const WhiteboardSnapshot: Model<IWhiteboardSnapshot> =
  mongoose.models.WhiteboardSnapshot ||
  mongoose.model<IWhiteboardSnapshot>("WhiteboardSnapshot", WhiteboardSnapshotSchema);
