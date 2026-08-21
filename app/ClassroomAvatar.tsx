import Image from "next/image";
import { classroomAvatarOption } from "./classroom-avatars";

export function ClassroomAvatar({
  avatarKey,
  mascot,
}: {
  avatarKey?: string | null;
  mascot: string;
}) {
  const teacherAvatar = classroomAvatarOption(avatarKey);

  return (
    <span className={`classroom-avatar${teacherAvatar ? " has-teacher" : ""}`} aria-hidden="true">
      {teacherAvatar ? (
        <Image
          src={teacherAvatar.src}
          width={512}
          height={512}
          alt=""
          draggable="false"
          unoptimized
        />
      ) : (
        <span className="classroom-avatar__emoji">{mascot}</span>
      )}
    </span>
  );
}
