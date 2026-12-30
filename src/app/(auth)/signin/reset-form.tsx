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
import { useAuthActions } from "@convex-dev/auth/react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import {
  EmailFormValues,
  emailSchema,
  NewPasswordFormValues,
  newPasswordSchema,
} from "../schema";
import { FormProblem } from "./form-problem";

const FAILED =
  "Something went wrong, or there were too many tries. Check your connection, then try again in a few minutes.";

interface ResetFormProps {
  /** What was typed in the sign-in form. */
  startEmail: string;
  nextPage: string;
  onBack: () => void;
}

/** Asks for an email address, then for the code sent to it. */
export function ResetForm({ startEmail, nextPage, onBack }: ResetFormProps) {
  const [sentTo, setSentTo] = useState<string | null>(null);

  return (
    <>
      <h1 className="mt-6 text-3xl font-bold">
        {sentTo === null ? "Reset your password" : "Check your email"}
      </h1>
      {sentTo === null ? (
        <EmailStep startEmail={startEmail} onSent={setSentTo} />
      ) : (
        <CodeStep
          email={sentTo}
          nextPage={nextPage}
          onStartAgain={() => setSentTo(null)}
        />
      )}
      <Button variant="link" className="mt-6 px-0 touch:px-0" onClick={onBack}>
        Back to sign in
      </Button>
    </>
  );
}

function EmailStep({
  startEmail,
  onSent,
}: {
  startEmail: string;
  onSent: (email: string) => void;
}) {
  const { signIn } = useAuthActions();
  const form = useForm<EmailFormValues>({
    resolver: zodResolver(emailSchema),
    defaultValues: { email: startEmail },
  });
  const isBusy = form.formState.isSubmitting;

  useEffect(() => form.setFocus("email"), [form]);

  async function onSubmit({ email }: EmailFormValues) {
    try {
      await signIn("password", { flow: "reset", email });
      onSent(email);
    } catch (error) {
      console.error("Reset email failed", error);
      form.setError("root", {
        message:
          "We couldn't send the code. Try again in a few minutes. Your password has not changed.",
      });
    }
  }

  return (
    <Form {...form}>
      <form
        noValidate
        onSubmit={form.handleSubmit(onSubmit)}
        className="mt-3 space-y-5"
      >
        <p className="text-muted-foreground">
          We&apos;ll email you a code to choose a new one.
        </p>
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
        <FormProblem message={form.formState.errors.root?.message} />
        <Button size="lg" className="w-full sm:w-auto" disabled={isBusy}>
          {isBusy ? "Sending…" : "Email me a code"}
        </Button>
      </form>
    </Form>
  );
}

function CodeStep({
  email,
  nextPage,
  onStartAgain,
}: {
  email: string;
  nextPage: string;
  onStartAgain: () => void;
}) {
  const [isDone, setIsDone] = useState(false);
  const { signIn } = useAuthActions();
  const router = useRouter();
  const form = useForm<NewPasswordFormValues>({
    resolver: zodResolver(newPasswordSchema),
    defaultValues: { code: "", newPassword: "" },
  });
  const isBusy = form.formState.isSubmitting || isDone;

  useEffect(() => form.setFocus("code"), [form]);

  async function onSubmit(values: NewPasswordFormValues) {
    try {
      const { signingIn } = await signIn("password", {
        flow: "reset-verification",
        email,
        ...values,
      });
      if (signingIn) {
        // Stay busy until the notes appear.
        setIsDone(true);
        router.push(nextPage);
        return;
      }
      form.setError("root", {
        message: "That code is wrong or too old. Check it, or get a new one.",
      });
    } catch (error) {
      console.error("Password reset failed", error);
      form.setError("root", { message: FAILED });
    }
  }

  return (
    <Form {...form}>
      <form
        noValidate
        onSubmit={form.handleSubmit(onSubmit)}
        className="mt-3 space-y-5"
      >
        <p className="break-words text-muted-foreground">
          If <strong className="text-foreground">{email}</strong> has an account,
          a code is on its way. It works for 15 minutes. Look in your spam folder
          too.
        </p>
        {/* Tells password managers which account the new password is for. */}
        <input type="hidden" name="username" autoComplete="username" value={email} />
        <FormField
          control={form.control}
          name="code"
          render={({ field }) => (
            <FormItem>
              <FormLabel>8-digit code</FormLabel>
              <FormControl>
                <Input {...field} inputMode="numeric" autoComplete="one-time-code" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="newPassword"
          render={({ field }) => (
            <FormItem>
              <FormLabel>New password</FormLabel>
              <FormControl>
                <PasswordInput {...field} autoComplete="new-password" />
              </FormControl>
              <FormDescription>
                At least 8 characters. Your other devices will be signed out.
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormProblem message={form.formState.errors.root?.message} />
        <div className="flex flex-wrap gap-2">
          <Button size="lg" className="w-full sm:w-auto" disabled={isBusy}>
            {isBusy ? "Saving…" : "Save and sign in"}
          </Button>
          <Button
            type="button"
            size="lg"
            variant="outline"
            className="w-full sm:w-auto"
            disabled={isBusy}
            onClick={onStartAgain}
          >
            Get a new code
          </Button>
        </div>
      </form>
    </Form>
  );
}
