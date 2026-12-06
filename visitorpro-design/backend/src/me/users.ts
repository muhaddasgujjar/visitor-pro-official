import { users } from '../db/schema';

/** Columns the app role may read. Never select users.* : the password hash is not granted. */
export const userColumns = {
  id: users.id,
  username: users.username,
  name: users.name,
  email: users.email,
  phone: users.phone,
  avatarUrl: users.avatarUrl,
  title: users.title,
  avatarPreset: users.avatarPreset,
};

export type User = {
  id: string;
  username: string;
  name: string;
  email: string;
  phone: string | null;
  avatarUrl: string | null;
  title: string | null;
  avatarPreset: number | null;
};

export function toUser(row: User): User {
  return {
    id: row.id,
    username: row.username,
    name: row.name,
    email: row.email,
    phone: row.phone,
    avatarUrl: row.avatarUrl,
    title: row.title,
    avatarPreset: row.avatarPreset,
  };
}
