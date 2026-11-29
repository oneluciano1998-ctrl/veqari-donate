"use client";

import { useProfileImagePreview } from "@/lib/profile-image-preview";

type DonationPublicAvatarProps = {
  userId: string;
  initialImage: string | null;
  fallbackText: string;
};

export default function DonationPublicAvatar({
  userId,
  initialImage,
  fallbackText,
}: DonationPublicAvatarProps) {
  const previewImage = useProfileImagePreview(userId);
  const image = previewImage ?? initialImage;

  if (image) {
    return (
      <img
        className="donation-public-avatar-image"
        src={image}
        alt="รูปโปรไฟล์ครีเอเตอร์"
      />
    );
  }

  return <>{fallbackText}</>;
}
