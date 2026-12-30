import logo from "@/assets/logo.png";
import { Button } from "@/components/ui/button";
import {
  ArrowRight,
  BrainCircuit,
  FileSearch,
  NotebookPen,
  Sparkles,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";

const proofPoints = [
  {
    title: "Readable by default",
    description:
      "Capture raw thinking, meeting notes, and project fragments without turning your workspace into clutter.",
    icon: NotebookPen,
  },
  {
    title: "Ask across your notes",
    description:
      "Use AI to surface the line, paragraph, or note you forgot without manually hunting for it.",
    icon: FileSearch,
  },
  {
    title: "Built for real work",
    description:
      "A focused interface for professionals who need retrieval, synthesis, and calm under pressure.",
    icon: BrainCircuit,
  },
];

export default function Home() {
  return (
    <div className="page-shell">
      <main className="page-container relative py-8 sm:py-10 lg:py-14">
        <section className="bg-card relative overflow-hidden rounded-lg border px-5 py-6 sm:px-8 lg:px-12 lg:py-10">
          <div className="grid gap-10 lg:grid-cols-[minmax(0,1.15fr)_minmax(320px,0.85fr)] lg:items-center">
            <div className="space-y-8">
              <div className="bg-muted inline-flex items-center gap-3 rounded-full border border-border px-4 py-2 text-sm">
                <Image
                  src={logo}
                  alt="AI Notes logo"
                  width={24}
                  height={24}
                  className="opacity-70"
                />
                <span className="text-sm text-muted-foreground">
                  AI Notes for Knowledge Work
                </span>
              </div>

              <div className="space-y-5">
                <p className="text-sm text-muted-foreground">Editorial intelligence workspace</p>
                <h1 className="max-w-4xl text-5xl leading-tight font-semibold sm:text-6xl lg:text-7xl">
                  Notes that still make sense when the week gets noisy.
                </h1>
                <p className="max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
                  AI Notes helps professionals capture context, retrieve the
                  right idea fast, and turn scattered documents into a workspace
                  that answers back.
                </p>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row">
                <Button asChild size="lg" className="group">
                  <Link href="/notes">
                    Open workspace
                    <ArrowRight className="transition-transform group-hover:translate-x-0.5" />
                  </Link>
                </Button>
                <Button asChild variant="outline" size="lg">
                  <Link href="/signin">See the sign-in flow</Link>
                </Button>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="bg-muted rounded-md border p-4">
                  <div className="text-sm text-muted-foreground">Retrieval</div>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    Semantic search across your own writing, not a generic chat
                    feed.
                  </p>
                </div>
                <div className="bg-muted rounded-md border p-4">
                  <div className="text-sm text-muted-foreground">Workflow</div>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    Capture, revisit, and refine decisions in a calmer product
                    shell.
                  </p>
                </div>
                <div className="bg-muted rounded-md border p-4">
                  <div className="text-sm text-muted-foreground">Clarity</div>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    Strong reading hierarchy across notes, summaries, and AI
                    answers.
                  </p>
                </div>
              </div>
            </div>

            <div className="relative">
              <div className="mb-3 hidden justify-end lg:flex">
                <div className="bg-muted inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm text-muted-foreground">
                  <Sparkles className="size-4 text-muted-foreground" />
                  Assistant grounded in your notes
                </div>
              </div>
              <div className="bg-muted relative overflow-hidden rounded-lg border p-4 sm:p-5">
                <div className="relative space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-muted-foreground">Workspace preview</p>
                      <h2 className="mt-2 text-2xl font-semibold">
                        Decision notebook
                      </h2>
                    </div>
                    <div className="bg-muted rounded-full border px-3 py-1 text-sm text-muted-foreground">
                      Live with AI
                    </div>
                  </div>

                  <div className="bg-card rounded-md border p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm text-muted-foreground">This morning</p>
                        <h3 className="mt-2 text-xl font-semibold">
                          Q3 launch review
                        </h3>
                      </div>
                      <div className="rounded-full bg-muted px-3 py-1 text-sm font-semibold text-muted-foreground">
                        3 linked answers
                      </div>
                    </div>
                    <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
                      We need a tighter launch brief, one pricing rationale,
                      and fewer disconnected meeting notes before the next exec
                      review.
                    </p>
                    <div className="mt-5 rounded-md border border-border bg-background p-4">
                      <div className="flex items-center gap-2 text-sm font-semibold">
                        <Sparkles className="size-4 text-muted-foreground" />
                        AI answer
                      </div>
                      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                        Across your recent notes, the strongest recurring risk
                        is inconsistent positioning between the pricing memo and
                        launch narrative.
                      </p>
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="bg-card rounded-md border p-4">
                      <p className="text-sm text-muted-foreground">Notes captured</p>
                      <p className="mt-3 text-3xl font-semibold">126</p>
                      <p className="mt-2 text-sm text-muted-foreground">
                        Personal research, meetings, drafts, and decision logs.
                      </p>
                    </div>
                    <div className="bg-card rounded-md border p-4">
                      <p className="text-sm text-muted-foreground">Useful answer speed</p>
                      <p className="mt-3 text-3xl font-semibold">&lt; 10 sec</p>
                      <p className="mt-2 text-sm text-muted-foreground">
                        Ask once and get grounded responses from your own notes.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="grid gap-4 py-8 sm:py-10 lg:grid-cols-3">
          {proofPoints.map(({ title, description, icon: Icon }) => (
            <article
              key={title}
              className="bg-card rounded-lg border p-6"
            >
              <div className="flex items-center gap-3">
                <div className="rounded-md bg-muted p-3 text-muted-foreground">
                  <Icon className="size-5" />
                </div>
                <h2 className="text-2xl font-semibold">{title}</h2>
              </div>
              <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
                {description}
              </p>
            </article>
          ))}
        </section>
      </main>
    </div>
  );
}
