// Export all schema definitions
export * from "./schema";

// Database client placeholder for SQLite
export const db = {
  // Database operations will be added here
};

// Re-export specific items for convenience
export {
  usersTable,
  worksTable,
  bookingsTable,
  coursesTable,
  enrollmentsTable,
  applicationsTable,
  expertsTable,
  pageViewsTable,
  dailyPostsTable,
  USER_ROLES,
} from "./schema";

export default db;
