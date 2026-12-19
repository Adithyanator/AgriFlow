import { env } from "./config/env.js";
import { db } from "./lib/db.js";
import { bindApplicationPorts } from "./lib/bootstrap.js";
import { app } from "./app.js";

bindApplicationPorts();
await db.$connect();
const server = app.listen(
  env.PORT,
  env.NODE_ENV === "production" ? "0.0.0.0" : "127.0.0.1",
  () => console.log("AgriFlow API on port", env.PORT),
);
for (const signal of ["SIGTERM", "SIGINT"])
  process.once(signal, () => server.close(() => void db.$disconnect()));
