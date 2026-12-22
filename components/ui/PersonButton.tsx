"use client";

import { ROLE_LABEL } from "@/lib/role";
import { useRole } from "@/components/role/RoleProvider";

export const OPEN_PERSON = "gg:person";

/** Who this phone belongs to. The switcher itself lives in the tab bar, which is on every page. */
export function PersonButton() {
  const role = useRole();
  if (!role) return null;
  return (
    <button
      onClick={() => window.dispatchEvent(new Event(OPEN_PERSON))}
      className="icon-btn btn-weave text-base font-bold"
      aria-label={`Signed in as ${ROLE_LABEL[role]}. Switch person.`}
    >
      {ROLE_LABEL[role][0]}
    </button>
  );
}
