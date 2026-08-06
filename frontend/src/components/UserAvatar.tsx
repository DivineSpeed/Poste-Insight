import { Avatar } from "antd";
import { BRAND_COLORS, FONT_FAMILY } from "../theme/tokens";
import { getInitials } from "../lib/getInitials";

interface UserAvatarProps {
  fullName: string;
  size?: number;
}

// A thin wrapper over AntD's own Avatar (children = initials, not a
// hand-rolled circle+span) — see conventions.md's Design system
// subsection. Two real callers from the start: AppTopbar's identity chip
// and UserDetailDrawer's header.
export function UserAvatar({ fullName, size = 32 }: UserAvatarProps) {
  return (
    <Avatar
      size={size}
      style={{ backgroundColor: BRAND_COLORS.navy, fontFamily: FONT_FAMILY, fontWeight: 600, flexShrink: 0 }}
    >
      {getInitials(fullName)}
    </Avatar>
  );
}
