export type RoomType = "COLLABORATIVE" | "BATTLE";

export type RoomMemberRole = "OWNER" | "MEMBER";

export interface CreateRoomInput {
  name: string;
  type?: RoomType;
  language?: string;
}

export interface JoinRoomInput {
  roomId: string;
}

export interface RoomMember {
  id: string;
  userId: string;
  roomId: string;
  role: RoomMemberRole;
  joinedAt: Date;
  leftAt: Date | null;
}

export interface RoomResponse {
  id: string;
  name: string;
  type: RoomType;
  language: string;
  creatorId: string;
  createdAt: Date;
  members: RoomMember[];
}