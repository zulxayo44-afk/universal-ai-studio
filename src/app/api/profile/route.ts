import { z } from "zod";
import { handle, json } from "@/lib/http";
import { requireApiUser } from "@/lib/auth";
import { adminClient } from "@/lib/supabase/admin";

const schema = z.object({
  full_name: z.string().trim().min(1).max(80).optional(),
  preferences: z
    .object({
      defaultImageAspect: z.string().max(10).optional(),
      defaultVideoModel: z.string().max(40).optional(),
      emailNotifications: z.boolean().optional(),
    })
    .optional(),
});

export const PATCH = handle(async (req: Request) => {
  const user = await requireApiUser();
  const body = schema.parse(await req.json());
  // Whitelisted fields only — role/ban/credits can never be changed here.
  await adminClient().from("profiles").update(body as never).eq("id", user.id);
  return json({ ok: true });
});
