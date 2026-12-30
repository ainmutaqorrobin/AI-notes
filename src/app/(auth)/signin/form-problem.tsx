/** Says why a form was refused. Always rendered, so screen readers notice. */
export function FormProblem({ message }: { message: string | undefined }) {
  return (
    <div role="alert">
      {message && (
        <p className="rounded-md border border-destructive px-4 py-3 text-destructive">
          {message}
        </p>
      )}
    </div>
  );
}
