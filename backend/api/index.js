import app from '../server.js';
import { initDatabase } from '../database.js';

let initPromise = null;

export default async function handler(req, res) {
  if (!initPromise) {
    initPromise = initDatabase().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  await initPromise;
  return app(req, res);
}
