export interface UserProfile {
  id: string;
  username: string;
  email: string;
  name: string | null;
  avatarUrl: string | null;

  rating: number;
  totalSolved: number;
  totalBattles: number;
  battlesWon: number;

  createdAt: Date;
}