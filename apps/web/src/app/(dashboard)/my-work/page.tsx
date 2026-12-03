import type { Metadata } from "next";
import { MyWork } from "@/components/features/work/MyWork";

export const metadata: Metadata = { title: "My work" };

export default function MyWorkPage() {
  return <MyWork />;
}
