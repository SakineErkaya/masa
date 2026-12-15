import { redirect } from "next/navigation";

// No public landing page yet: the panel is the entry point
export default function Home() {
  redirect("/dashboard");
}
