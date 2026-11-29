import { headers } from "next/headers";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  PUBLIC_CREATOR_FILTER,
  isValidUsername,
} from "@/lib/follow";
import CreatorProfileInteractions from "./creator-profile-interactions";
import "./creator-profile.css";

type PublicCreatorPageProps = {
  params: Promise<{ username: string }>;
};

export const dynamic = "force-dynamic";

export default async function PublicCreatorPage({
  params,
}: PublicCreatorPageProps) {
  const { username } = await params;
  if (!isValidUsername(username)) notFound();

  const creator = await prisma.user.findFirst({
    where: {
      AND: [
        PUBLIC_CREATOR_FILTER,
        { username: { equals: username, mode: "insensitive" } },
      ],
    },
    select: {
      id: true,
      name: true,
      username: true,
      displayUsername: true,
      image: true,
      donationPageSetting: {
        select: {
          slug: true,
          displayName: true,
        },
      },
    },
  });

  if (!creator?.username) notFound();

  const [session, followersCount, followingCount] = await Promise.all([
    auth.api.getSession({ headers: await headers() }),
    prisma.follow.count({
      where: {
        creatorId: creator.id,
        followerId: { not: creator.id },
        follower: {
          accountStatus: "ACTIVE",
          emailVerified: true,
        },
      },
    }),
    prisma.follow.count({
      where: {
        followerId: creator.id,
        creatorId: { not: creator.id },
        creator: PUBLIC_CREATOR_FILTER,
      },
    }),
  ]);
  const profileName = creator.displayUsername?.trim() || creator.name;

  return (
    <main className="vq-public-creator">
      <header className="vq-public-creator-nav">
        <Link className="vq-public-creator-brand" href="/">
          <span className="vq-public-creator-brand-mark" aria-hidden="true">
            V
          </span>
          <span>VEQARI DONATE</span>
        </Link>
        <nav aria-label="เมนูหลัก">
          <Link href="/">หน้าแรก</Link>
          <span aria-current="page">โปรไฟล์ครีเอเตอร์</span>
        </nav>
      </header>

      <div className="vq-public-creator-content">
        <section
          className="vq-public-creator-card"
          aria-labelledby="vq-public-creator-name"
        >
          <div className="vq-public-creator-cover" aria-hidden="true" />
          <div className="vq-public-creator-identity">
            <div className="vq-public-creator-avatar" aria-hidden="true">
              {creator.image ? (
                <Image
                  src={creator.image}
                  alt=""
                  width={92}
                  height={92}
                  unoptimized
                />
              ) : (
                profileName.trim().charAt(0).toUpperCase() || "V"
              )}
            </div>
            <div className="vq-public-creator-copy">
              <p className="vq-public-creator-eyebrow">CREATOR PROFILE</p>
              <h1 id="vq-public-creator-name">{profileName}</h1>
              <p className="vq-public-creator-username">
                @{creator.username}
              </p>
            </div>
            <div className="vq-public-creator-actions">
              <CreatorProfileInteractions
                username={creator.username}
                authenticated={Boolean(session?.user?.id)}
                isOwner={session?.user?.id === creator.id}
                initialFollowersCount={followersCount}
                initialFollowingCount={followingCount}
                donationPageSlug={creator.donationPageSetting?.slug ?? null}
              />
            </div>
          </div>
        </section>

        <section
          className="vq-public-creator-activity"
          aria-labelledby="vq-public-creator-activity-title"
        >
          <div>
            <p className="vq-public-creator-eyebrow">COMMUNITY</p>
            <h2 id="vq-public-creator-activity-title">กิจกรรมครีเอเตอร์</h2>
          </div>
          <p>พื้นที่กิจกรรมจะแสดงเมื่อมีข้อมูลที่พร้อมเผยแพร่</p>
        </section>
      </div>
    </main>
  );
}
