import { createApp } from "./app";
import { env } from "./config/env";

const app = createApp();

app.listen(env.PORT, () => {
  console.log(`mock-bi-api listening on port ${env.PORT}`);
});
