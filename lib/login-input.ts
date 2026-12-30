import { z } from "zod";

export const passwordInput = z.string().min(12, "Use a password with at least 12 characters.").max(200, "That password is too long.");
export const loginInput = z.object({
  name: z.string().trim().min(1, "Enter a name.").max(80),
  email: z.string().trim().pipe(z.email("Check the email address.")),
  password: passwordInput,
});
export const idInput = z.uuid();
