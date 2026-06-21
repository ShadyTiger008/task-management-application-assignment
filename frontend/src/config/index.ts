// 1. Export configuration variables for the frontend.
export const config = {
  // 2. apiUrl tells the frontend where the backend NestJS server is running.
  // In production, it points to the deployed URL, but in local development, it loads from process.env.NEXT_PUBLIC_API_URL.
  apiUrl: process.env.NEXT_PUBLIC_API_URL ?? "https://task-management-application-assignment.onrender.com",
};
