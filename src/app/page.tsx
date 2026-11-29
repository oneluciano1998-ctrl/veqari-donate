import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import CreatorFeed from "./creator-feed";
import GuestHomepage from "./guest-homepage";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    return <GuestHomepage />;
  }

  return (
    <CreatorFeed
      user={{
        name: session.user.name || "ผู้ใช้งาน VEQARI",
        email: session.user.email || "",
      }}
    />
  );
}
