import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { readDeviceShortlist, removeFromDevice } from "@/lib/device-shortlist";

let moving = false;

/** After sign-in, moves courses saved on this device to the account. Only ever adds to it. */
export function DeviceShortlistSync() {
  const { user } = useAuth();
  const userId = user?.id;
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!userId || moving) return;
    const codes = readDeviceShortlist();
    if (codes.length === 0) return;

    async function move(id: string) {
      moving = true;
      try {
        const { error } = await supabase.from("shortlists").upsert(
          codes.map((code) => ({ user_id: id, course_code: code })),
          { onConflict: "user_id,course_code", ignoreDuplicates: true },
        );
        // Still on the device, so the next visit tries again.
        if (error) throw error;
        removeFromDevice(codes);
        for (const key of ["shortlist", "achievement-shortlist", "achievement-earned"])
          void queryClient.invalidateQueries({ queryKey: [key] });
        toast.success(
          codes.length === 1
            ? `${codes[0]} is now saved to your account`
            : `${codes.length} courses are now saved to your account`,
        );
      } catch (error) {
        console.error("Could not move the device shortlist to the account", error);
        toast.error("Couldn't add the courses saved on this device to your account yet.");
      } finally {
        moving = false;
      }
    }
    void move(userId);
  }, [userId, queryClient]);

  return null;
}
