import "dotenv/config";
import { runBackgroundWorker } from "../src/lib/background-worker";
import { db } from "../src/lib/db";

runBackgroundWorker()
  .then((result) => console.log(JSON.stringify(result, null, 2)))
  .finally(() => db.$disconnect());
