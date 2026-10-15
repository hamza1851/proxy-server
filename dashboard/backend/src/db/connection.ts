import mongoose from 'mongoose';
import { config } from '../config/index.js';
import { ConfigService } from '../services/configService.js';

let isConnected = false;

export const isDbConnected = (): boolean => isConnected;

export async function connectDatabase(): Promise<boolean> {
  if (!config.mongoUri) {
    console.log('[Database] MONGODB_URI not set. Running with local storage fallback.');
    return false;
  }

  try {
    console.log('[Database] Connecting to MongoDB...');
    await mongoose.connect(config.mongoUri, {
      serverSelectionTimeoutMS: 5000,
    });
    isConnected = true;
    console.log('[Database] MongoDB connection established successfully.');

    // Seed initial configs if empty
    await ConfigService.seedDefaults();

    mongoose.connection.on('disconnected', () => {
      isConnected = false;
      console.warn('[Database] MongoDB disconnected. Falling back to memory/local storage.');
    });

    mongoose.connection.on('reconnected', () => {
      isConnected = true;
      console.log('[Database] MongoDB reconnected.');
    });

    return true;
  } catch (err) {
    console.warn('[Database] Failed to connect to MongoDB. Using local storage fallback:', err);
    isConnected = false;
    return false;
  }
}
