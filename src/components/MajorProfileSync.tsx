import { useEffect, useRef } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useMajor } from "@/hooks/use-major";
import { saveYear, useYear } from "@/hooks/use-year";
import { useProfile, useUpdateProfile } from "@/lib/profile";

/**
 * Keeps this browser's program and year in step with the signed-in profile: a new device
 * adopts what the profile says, and picking them here saves them to the profile.
 */
export function MajorProfileSync() {
  const { user } = useAuth();
  const { data: profile } = useProfile(user?.id);
  const { major, setMajor, hydrated } = useMajor();
  const year = useYear();
  const update = useUpdateProfile();
  const synced = useRef<{ userId: string; majorId: string | null; year: number | null } | null>(
    null,
  );

  useEffect(() => {
    if (!hydrated || !profile) return;

    if (synced.current?.userId !== profile.id) {
      synced.current = { userId: profile.id, majorId: profile.major_id, year: profile.year };
      const adoptMajor = !major && profile.major_id;
      const adoptYear = !year && profile.year;
      if (adoptMajor) setMajor(profile.major_id);
      if (adoptYear) saveYear(profile.year);
      if (adoptMajor || adoptYear) return;
    }

    const changes: { major_id?: string; year?: number } = {};
    if (major && major !== profile.major_id && major !== synced.current.majorId)
      changes.major_id = major;
    if (year && year !== profile.year && year !== synced.current.year) changes.year = year;
    if (Object.keys(changes).length === 0) return;
    synced.current = {
      userId: profile.id,
      majorId: changes.major_id ?? synced.current.majorId,
      year: changes.year ?? synced.current.year,
    };
    update.mutate(changes);
    // update.mutate is stable enough for this fire-and-forget sync.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, profile, major, year]);

  return null;
}
