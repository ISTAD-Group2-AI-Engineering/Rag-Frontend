import type { Metadata } from "next";
import { CodeReviewerWorkspace } from "@/components/code-reviewer/CodeReviewerWorkspace";

export const metadata: Metadata = {
  title: "Code Reviewer Agent — Studio Reviewer",
  description:
    "Claude-style AI Code Reviewer Agent integrated with Studio Reviewer RAG (PDF guidelines + codebase context).",
};

export default function CodeReviewerPage() {
  return <CodeReviewerWorkspace />;
}
