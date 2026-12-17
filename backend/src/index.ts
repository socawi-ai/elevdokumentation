import "dotenv/config";
import { app } from "./app.js";

const port = Number(process.env.PORT ?? 3000);
// All interfaces in production (inside the container, where Docker's port
// mapping decides who can reach it); localhost otherwise, so a dev server
// with real student data isn't reachable from the network. HOST overrides.
const host = process.env.HOST ?? (process.env.NODE_ENV === "production" ? "0.0.0.0" : "127.0.0.1");

app.listen(port, host, () => {
  console.log(`Backend listening on http://${host}:${port}`);
});
