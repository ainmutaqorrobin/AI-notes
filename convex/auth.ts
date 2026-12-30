import {
  ConvexCredentials,
  ConvexCredentialsUserConfig,
} from "@convex-dev/auth/providers/ConvexCredentials";
import { Email } from "@convex-dev/auth/providers/Email";
import { Password } from "@convex-dev/auth/providers/Password";
import { convexAuth } from "@convex-dev/auth/server";
import { internal } from "./_generated/api";
import { Id } from "./_generated/dataModel";
import { sendEmail } from "./email";

const CODE_MINUTES = 15;

const ResetCode = Email({
  id: "password-reset",
  maxAge: CODE_MINUTES * 60,
  // Short enough to type. Wrong guesses are limited to 10 an hour.
  async generateVerificationToken() {
    const [random] = crypto.getRandomValues(new Uint32Array(1));
    return String(random % 100_000_000).padStart(8, "0");
  },
  async sendVerificationRequest({ identifier, token }) {
    await sendEmail({
      to: identifier,
      subject: "Your AI Notes reset code",
      text: `Your code is ${token.slice(0, 4)} ${token.slice(4)}

Enter it in AI Notes to choose a new password. It works for ${CODE_MINUTES} minutes.

If you did not ask for this, you can ignore this email. Your password has not changed.`,
    });
  },
});

// The library keeps the settings it runs with here, but not in its types.
const { options } = Password({ reset: ResetCode }) as unknown as {
  options: ConvexCredentialsUserConfig;
};
type Params = Parameters<typeof options.authorize>[0];
type Ctx = Parameters<typeof options.authorize>[1];

/**
 * Wrong details, an email that already has an account, or a wrong, old or
 * someone else's reset code.
 */
const REFUSED =
  /InvalidAccountId|InvalidSecret|already exists|Could not verify code|Short verification code/;

/**
 * Signs in with email and password, and resets a password with an emailed code.
 *
 * A refused attempt returns null instead of throwing. Convex hides error
 * messages in production, so the sign-in form could not tell a wrong password
 * from a real failure.
 */
const PasswordSignIn = ConvexCredentials({
  ...options,
  authorize: async (params, ctx) => {
    if (params.flow === "reset") return await emailResetCode(params, ctx);
    try {
      return await options.authorize(
        params.flow === "reset-verification" ? pickResetParams(params) : params,
        ctx
      );
    } catch (error) {
      if (error instanceof Error && REFUSED.test(error.message)) return null;
      throw error;
    }
  },
});

/** Always returns null, so that nobody can find out who has an account. */
async function emailResetCode({ email }: Params, ctx: Ctx) {
  if (typeof email !== "string") throw new Error("Missing email");

  const reserved: Id<"resetEmails"> | null = await ctx.runMutation(
    internal.passwordReset.reserveEmail,
    { email }
  );
  if (!reserved) return null;

  try {
    // Only the email is passed on. With a code, the library would sign in.
    await options.authorize({ flow: "reset", email }, ctx);
  } catch (error) {
    await ctx.runMutation(internal.passwordReset.releaseEmail, { id: reserved });
    throw error;
  }
  return null;
}

/**
 * The library counts wrong codes per email, and does not count them at all if
 * the email is missing. So insist on it, and pass on nothing unexpected.
 */
function pickResetParams({ flow, email, code, newPassword }: Params): Params {
  if (
    typeof email !== "string" ||
    typeof code !== "string" ||
    typeof newPassword !== "string"
  )
    throw new Error("Missing email, code or new password");
  return { flow, email, code, newPassword };
}

export const { auth, signIn, signOut, store, isAuthenticated } = convexAuth({
  providers: [PasswordSignIn],
});
