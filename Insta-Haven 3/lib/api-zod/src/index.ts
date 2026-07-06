// Zod validation schemas for API contracts
// Shared validation rules across frontend and backend

import { z } from 'zod';

// Example schemas
export const UserSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  name: z.string().optional(),
});

export type User = z.infer<typeof UserSchema>;

// Export all schemas from here
export const Schemas = {
  User: UserSchema,
};

export default Schemas;
