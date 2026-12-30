import { z } from "zod";

export const signinSchema = z.object({
  email: z.string().email({
    message: "Enter an email address, like you@example.com.",
  }),
  password: z.string().min(8, {
    message: "Use at least 8 characters.",
  }),
});

export type AuthFormValues = z.infer<typeof signinSchema>;
