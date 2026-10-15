import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import { config } from '../config/index.js';
import { UserModel } from '../db/models/User.js';
import { isDbConnected } from '../db/connection.js';

/**
 * Single operator account. The password is only ever stored as a bcrypt hash (cost 12), in MongoDB when
 * connected, otherwise in data/admin.json. PANEL_ADMIN_PASSWORD from .env is just the *first-boot* password:
 * once a hash is stored, the env value no longer works – so changing the password really changes it.
 */
interface Admin {
  username: string;
  passwordHash: string;
  /** ms epoch; JWTs issued before this are rejected */
  passwordChangedAt: number;
}

const FILE = path.resolve(path.dirname(config.dataPath), 'admin.json');
const COST = 12;
export const MIN_LEN = 12;

let cache: { at: number; admin: Admin } | null = null;

const readFile = (): Admin | null => {
  try {
    return JSON.parse(fs.readFileSync(FILE, 'utf-8'));
  } catch {
    return null;
  }
};

const load = async (): Promise<Admin> => {
  if (cache && Date.now() - cache.at < 10_000) return cache.admin;
  let admin: Admin | null = null;
  if (isDbConnected()) {
    const u: any = await UserModel.findOne({ username: config.adminUser }).lean();
    if (u) admin = { username: u.username, passwordHash: u.passwordHash, passwordChangedAt: Number(u.passwordChangedAt) || 0 };
  } else {
    admin = readFile();
  }
  if (!admin) {
    // first boot: hash the env password and persist it
    admin = { username: config.adminUser, passwordHash: await bcrypt.hash(config.adminPassword, COST), passwordChangedAt: 0 };
    await save(admin);
  }
  cache = { at: Date.now(), admin };
  return admin;
};

const save = async (admin: Admin): Promise<void> => {
  if (isDbConnected()) {
    await UserModel.findOneAndUpdate({ username: admin.username }, { $set: { passwordHash: admin.passwordHash, passwordChangedAt: admin.passwordChangedAt }, $setOnInsert: { role: 'operator' } }, { upsert: true });
  } else {
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    fs.writeFileSync(FILE, JSON.stringify(admin), { mode: 0o600 });
  }
  cache = { at: Date.now(), admin };
};

export class AdminService {
  public static async verify(username: string, password: string): Promise<boolean> {
    const admin = await load();
    // always run bcrypt so a wrong username costs the same time as a wrong password
    const ok = await bcrypt.compare(password, admin.passwordHash);
    return ok && username === admin.username;
  }

  public static async passwordChangedAt(): Promise<number> {
    try {
      return (await load()).passwordChangedAt;
    } catch {
      return 0;
    }
  }

  /** Returns an error message, or null on success. */
  public static async changePassword(current: string, next: string): Promise<string | null> {
    const admin = await load();
    if (!(await bcrypt.compare(current, admin.passwordHash))) return 'Current password is incorrect';
    if (next.length < MIN_LEN) return `New password must be at least ${MIN_LEN} characters`;
    if (Buffer.byteLength(next) > 72) return 'New password is too long (max 72 bytes – a bcrypt limit)';
    if (next === current) return 'New password must differ from the current one';
    await save({ ...admin, passwordHash: await bcrypt.hash(next, COST), passwordChangedAt: Date.now() });
    return null;
  }
}
