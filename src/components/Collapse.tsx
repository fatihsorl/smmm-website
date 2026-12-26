import type { ReactNode } from "react";

/** İçeriğini yüksekliğiyle birlikte yumuşakça açıp kapatır. */
export default function Collapse({
  id,
  open,
  children,
}: {
  id?: string;
  open: boolean;
  children: ReactNode;
}) {
  return (
    <div
      id={id}
      inert={!open}
      className={`grid transition-[grid-template-rows] duration-500 ease-[cubic-bezier(.3,.7,.2,1)] ${
        open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
      }`}
    >
      <div
        className={`min-h-0 overflow-hidden transition-opacity ${
          open ? "opacity-100 delay-100 duration-500" : "opacity-0 duration-200"
        }`}
      >
        {children}
      </div>
    </div>
  );
}
