"use client";

import { PasswordInput } from "@/components/password-input";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { useAuthActions } from "@convex-dev/auth/react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { AuthFormValues, signinSchema } from "../schema";
import { FormProblem } from "./form-problem";
import { ResetForm } from "./reset-form";

type Flow = "signIn" | "signUp";

const copy = {
  signIn: {
    tab: "Sign in",
    title: "Sign in to your notes",
    submit: "Sign in",
    busy: "Signing in…",
    refused:
      "That email and password don't match. Check both, or create an account.",
  },
  signUp: {
    tab: "Create account",
    title: "Create your account",
    submit: "Create account",
    busy: "Creating account…",
    refused: "That email already has an account. Sign in instead.",
  },
};

interface SigninFormProps {
  startWithCreate: boolean;
  /** Where to go after signing in. */
  nextPage: string;
}

export function SigninForm({ startWithCreate, nextPage }: SigninFormProps) {
  const [flow, setFlow] = useState<Flow>(startWithCreate ? "signUp" : "signIn");
  const [isBusy, setIsBusy] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const { signIn } = useAuthActions();
  const router = useRouter();
  const text = copy[flow];

  const form = useForm<AuthFormValues>({
    resolver: zodResolver(signinSchema),
    defaultValues: { email: "", password: "" },
  });

  async function onSubmit(values: AuthFormValues) {
    setIsBusy(true);
    try {
      const { signingIn } = await signIn("password", { ...values, flow });
      if (signingIn) {
        // Stay busy until the notes appear.
        router.push(nextPage);
        return;
      }
      form.setError("root", { message: text.refused });
    } catch (error) {
      console.error("Sign-in failed", error);
      form.setError("root", {
        message:
          "Something went wrong, or there were too many tries. Check your connection, then try again in a few minutes.",
      });
    }
    setIsBusy(false);
  }

  if (isResetting)
    return (
      <ResetForm
        startEmail={form.getValues("email")}
        nextPage={nextPage}
        onBack={() => setIsResetting(false)}
      />
    );

  return (
    <>
      <h1 className="mt-6 text-3xl font-bold">{text.title}</h1>

      <div
        role="group"
        aria-label="Sign in or create an account"
        className="mt-6 grid grid-cols-2 gap-1 rounded-md bg-secondary p-1"
      >
        {(["signIn", "signUp"] as const).map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={flow === option}
            disabled={isBusy}
            onClick={() => {
              setFlow(option);
              form.clearErrors();
            }}
            className={cn(
              "h-8 rounded-sm text-sm font-semibold touch:h-10 text-muted-foreground transition-colors focus-visible:outline-2",
              flow === option && "border border-input bg-card text-foreground"
            )}
          >
            {copy[option].tab}
          </button>
        ))}
      </div>

      <Form {...form}>
        <form
          noValidate
          onSubmit={form.handleSubmit(onSubmit)}
          className="mt-6 space-y-5"
        >
          <FormField
            control={form.control}
            name="email"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Email</FormLabel>
                <FormControl>
                  <Input {...field} type="email" autoComplete="username" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="password"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Password</FormLabel>
                <FormControl>
                  <PasswordInput
                    {...field}
                    autoComplete={
                      flow === "signIn" ? "current-password" : "new-password"
                    }
                  />
                </FormControl>
                {flow === "signUp" && (
                  <FormDescription>
                    At least 8 characters.
                  </FormDescription>
                )}
                <FormMessage />
              </FormItem>
            )}
          />

          <FormProblem message={form.formState.errors.root?.message} />

          <Button size="lg" className="w-full sm:w-auto" disabled={isBusy}>
            {isBusy ? text.busy : text.submit}
          </Button>
        </form>
      </Form>

      {flow === "signIn" && (
        <Button
          variant="link"
          className="mt-4 px-0 touch:px-0"
          disabled={isBusy}
          onClick={() => {
            form.clearErrors();
            setIsResetting(true);
          }}
        >
          Forgot your password?
        </Button>
      )}
    </>
  );
}
