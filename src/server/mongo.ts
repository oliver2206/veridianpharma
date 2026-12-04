import { MongoClient, type Db } from 'mongodb';

let client: MongoClient | undefined;
let database: Db | undefined;

export async function connectToMongo(): Promise<Db> {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGODB_URI is required to connect to MongoDB Atlas.');
  }

  if (database) return database;

  client = new MongoClient(uri, {
    maxPoolSize: 10,
    serverSelectionTimeoutMS: 10000,
  });
  await client.connect();
  database = client.db(process.env.MONGODB_DB_NAME || 'veridianpharma');

  await Promise.all([
    database.collection('staff').createIndex({ uid: 1 }, { unique: true }),
    database.collection('staffInvites').createIndex({ email: 1 }),
    database.collection('sales').createIndex({ sellerUid: 1, saleDate: -1 }),
    database.collection('medicines').createIndex({ pharmacyBranch: 1, name: 1 }),
    database.collection('authUsers').createIndex({ email: 1 }, { unique: true }),
    database.collection('sessions').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    database.collection('authTokens').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
  ]);

  return database;
}

export function getMongoDatabase(): Db {
  if (!database) {
    throw new Error('MongoDB is not connected. Configure MONGODB_URI and restart the server.');
  }
  return database;
}

export async function closeMongoConnection(): Promise<void> {
  if (client) await client.close();
  client = undefined;
  database = undefined;
}
