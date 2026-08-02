-- Runs automatically on first Postgres container init (official image
-- convention: any .sql/.sh in /docker-entrypoint-initdb.d runs once against
-- a fresh data volume). Creates the second database tests run against —
-- see conventions.md's Testing section for why a separate database, not a
-- separate container, and TEST_DATABASE_URL in .env.example.
CREATE DATABASE poste_insight_test;
