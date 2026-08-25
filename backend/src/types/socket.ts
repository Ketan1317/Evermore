export interface SocketUser {
  id: string;
  username?: string;
}

export interface JoinRoomEvent {
  roomId: string;
}

export interface LeaveRoomEvent {
  roomId: string;
}

export interface SendMessageEvent {
  roomId: string;
  content: string;
}

export interface ExecutionCompletedEvent {
  executionId: string;
  submissionId: string;
  status: string;
  verdict?: string;
}

export interface BattleSubmissionEvent {
  battleId: string;
  submissionId: string;
}