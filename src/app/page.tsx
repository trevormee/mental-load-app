import { redirect } from "next/navigation";
import { DEFAULT_AFTER_LOGIN } from "@/lib/auth/paths";

// Middleware sends signed-out visitors to /login before this runs.
export default function Home() {
  redirect(DEFAULT_AFTER_LOGIN);
}
