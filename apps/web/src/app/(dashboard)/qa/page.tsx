import type { Metadata } from "next";
import { ReviewQueue } from "@/components/features/qa/ReviewQueue";

export const metadata: Metadata = { title: "QA review" };

export default function ReviewPage() {
  return <ReviewQueue />;
}
