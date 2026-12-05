import 'dotenv/config';
import { MongoClient } from 'mongodb';

async function main() {
  if (!process.argv.includes('--confirm')) {
    throw new Error('Refusing to delete products. Run with --confirm after checking the target database.');
  }

  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGODB_URI is not configured; no database records were changed.');
  }

  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 10000 });
  try {
    await client.connect();
    const database = client.db(process.env.MONGODB_DB_NAME || 'veridianpharma');
    const collection = database.collection('medicines');
    const existingCount = await collection.countDocuments();
    const result = await collection.deleteMany({});
    console.log(`Deleted ${result.deletedCount} of ${existingCount} medicine records.`);
  } finally {
    await client.close();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Could not clear medicine records.');
  process.exitCode = 1;
});
