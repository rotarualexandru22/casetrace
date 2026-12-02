import { Notice } from "@/components/ui/Notice";

// Explains the free hosting cold start instead of leaving the visitor guessing.
export function ServerNotice() {
  return <Notice>The demo server is starting. This can take about a minute.</Notice>;
}
