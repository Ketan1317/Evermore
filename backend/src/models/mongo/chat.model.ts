import mongoose, { Schema, Document, Model } from "mongoose";

export interface IChatMessage extends Document {
  id: string;
  roomId: string;
  senderId: string; // References PostgreSQL User.id
  senderName: string;
  senderAvatar?: string;
  content: string;
  editedAt?: Date;
  deletedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const ChatMessageSchema = new Schema<IChatMessage>(
  {
    roomId: { type: String, required: true },
    senderId: { type: String, required: true },
    senderName: { type: String, required: true },
    senderAvatar: { type: String },
    content: { type: String, required: true },
    editedAt: { type: Date },
    deletedAt: { type: Date },
  },
  { timestamps: true },
);

ChatMessageSchema.index({ roomId: 1, createdAt: 1 });

ChatMessageSchema.set("toJSON", {
  virtuals: true,
  transform: (_doc, ret: Record<string, any>) => {
    ret.id = ret._id.toString();
    delete ret.__v;
    return ret;
  },
});
ChatMessageSchema.set("toObject", {
  virtuals: true,
  transform: (_doc, ret: Record<string, any>) => {
    ret.id = ret._id.toString();
    delete ret.__v;
    return ret;
  },
});

export const ChatMessage: Model<IChatMessage> =
  mongoose.models.ChatMessage || mongoose.model<IChatMessage>("ChatMessage", ChatMessageSchema);

// Backward-compatible alias
export const Message = ChatMessage;
export type IMessage = IChatMessage;
