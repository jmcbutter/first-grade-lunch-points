import Image from "next/image";
import { classroomAvatarUrl } from "./classroom-avatar";

export function ClassroomAvatar({
  avatarId,
  mascot,
}: {
  avatarId?: string | null;
  mascot: string;
}) {
  return (
    <span className={`classroom-avatar${avatarId ? " has-teacher" : ""}`} aria-hidden="true">
      {avatarId ? (
        <Image
          src={classroomAvatarUrl(avatarId)}
          width={256}
          height={256}
          alt=""
          draggable="false"
          loading="eager"
          unoptimized
        />
      ) : (
        <span className="classroom-avatar__emoji">{mascot}</span>
      )}
    </span>
  );
}
