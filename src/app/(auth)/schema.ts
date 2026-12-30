import { z } from "zod";

const email = z.string().email({
  message: "Enter an email address, like you@example.com.",
});
const password = z.string().min(8, {
  message: "Use at least 8 characters.",
});

export const signinSchema = z.object({ email, password });
export const emailSchema = z.object({ email });
export const newPasswordSchema = z.object({
  // The email shows the code with a gap in the middle, so people may type one.
  code: z
    .string()
    .transform((code) => code.replace(/\D/g, ""))
    .pipe(z.string().length(8, { message: "Enter the 8 digits from the email." })),
  newPassword: password,
});

export type AuthFormValues = z.infer<typeof signinSchema>;
export type EmailFormValues = z.infer<typeof emailSchema>;
export type NewPasswordFormValues = z.infer<typeof newPasswordSchema>;
