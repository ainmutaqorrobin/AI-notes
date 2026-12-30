import { convexAuth } from "@convex-dev/auth/server";
import {
  ConvexCredentials,
  ConvexCredentialsUserConfig,
} from "@convex-dev/auth/providers/ConvexCredentials";
import { Password } from "@convex-dev/auth/providers/Password";

// The library keeps the settings it runs with here, but not in its types.
const { options } = Password() as unknown as {
  options: ConvexCredentialsUserConfig;
};

/** A wrong email or password, or an email that already has an account. */
const REFUSED = /InvalidAccountId|InvalidSecret|already exists/;

/**
 * Signs in with email and password.
 *
 * A refused attempt returns null instead of throwing. Convex hides error
 * messages in production, so the sign-in form could not tell a wrong password
 * from a real failure.
 */
const PasswordSignIn = ConvexCredentials({
  ...options,
  authorize: async (params, ctx) => {
    try {
      return await options.authorize(params, ctx);
    } catch (error) {
      if (error instanceof Error && REFUSED.test(error.message)) return null;
      throw error;
    }
  },
});

export const { auth, signIn, signOut, store, isAuthenticated } = convexAuth({
  providers: [PasswordSignIn],
});
