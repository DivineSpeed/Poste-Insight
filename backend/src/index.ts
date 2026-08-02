import { createApp } from "./app";
import { env } from "./config/env";
import { syncOfficesFromBiApi } from "./services/office.service";

const app = createApp();

app.listen(env.PORT, () => {
  console.log(`Backend listening on port ${env.PORT}`);
});

// Fire-and-forget: nothing in auth/user management depends on Office data
// being present, so a slow or unreachable BI/ML API on startup shouldn't
// block the server from serving requests. Logged, not thrown — a startup
// race with mock-bi-api still warming up shouldn't crash the backend.
syncOfficesFromBiApi()
  .then(() => console.log("Office sync from BI/ML API completed"))
  .catch((error: unknown) => console.error("Office sync from BI/ML API failed:", error));
