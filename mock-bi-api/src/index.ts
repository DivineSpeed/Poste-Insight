import "dotenv/config";
import express from "express";

const app = express();
const port = Number(process.env.PORT) || 4100;

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.listen(port, () => {
  console.log(`mock-bi-api listening on port ${port}`);
});
