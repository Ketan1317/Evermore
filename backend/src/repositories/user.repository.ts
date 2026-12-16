import prisma from "../config/prisma.js";

export interface CreateUserData {
  id?: string;
  username: string;
  email: string;
  passwordHash?: string;
  name?: string;
  avatarUrl?: string | null;
  rating?: number;
  coins?: number;
}

export class UserRepository {
  async findById(id: string) {
    return prisma.user.findUnique({
      where: { id },
    });
  }

  async findByIdentifier(identifier: string) {
    const clean = identifier.toLowerCase().trim();
    return prisma.user.findFirst({
      where: {
        OR: [{ email: clean }, { username: clean }],
      },
    });
  }

  async create(data: CreateUserData) {
    return prisma.user.create({
      data: {
        id: data.id,
        username: data.username.toLowerCase().trim(),
        email: data.email.toLowerCase().trim(),
        passwordHash: data.passwordHash,
        name: data.name || data.username,
        avatarUrl: data.avatarUrl,
        rating: data.rating ?? 1000,
        coins: data.coins ?? 1000,
      },
    });
  }

  async updateProfile(userId: string, data: { avatarUrl?: string | null; name?: string }) {
    return prisma.user.update({
      where: { id: userId },
      data,
    });
  }
}

export const userRepository = new UserRepository();
