import { redirect } from "next/navigation";

// The queue is the landing page; it sends signed-out visitors to the login page.
export default function Home() {
  redirect("/alerts");
}
