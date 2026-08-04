import { QueryClient } from "@tanstack/react-query";

// Exported as a module singleton (not constructed inline in main.tsx) so
// api/http.ts can import it directly to clear the ["session"] cache on a
// 401 from any call — no callback-registration pattern, no imperative
// navigate() needed from outside React. See conventions.md.
export const queryClient = new QueryClient();
