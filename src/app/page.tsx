import { redirect } from "next/navigation";
import { defaultAuthenticatedRoute } from "@/config/navigation";
import { getSessionUser } from "@/lib/supabase/server";
import { resolveSupabaseAnonKey } from "@/platform/config/public-env";

export default async function HomePage() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !resolveSupabaseAnonKey()) {
    redirect("/login");
  }

  const user = await getSessionUser();

  if (user) {
    redirect(defaultAuthenticatedRoute);
  }

  redirect("/login");
}
