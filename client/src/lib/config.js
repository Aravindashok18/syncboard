// Empty in dev (Vite proxies /api and /socket.io); set VITE_API_URL when the
// client and API are deployed on different hosts.
export const API_URL = import.meta.env.VITE_API_URL || "";
