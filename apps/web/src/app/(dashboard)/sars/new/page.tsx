import type { Metadata } from "next";
import { NewSar } from "@/components/features/sars/NewSar";

export const metadata: Metadata = { title: "New SAR" };

export default function NewSarPage() {
  return <NewSar />;
}
