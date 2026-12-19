import { Outlet } from "react-router-dom";
import { Tractor } from "lucide-react";
export function AuthLayout() {
  return (
    <main className="min-h-dvh grid lg:grid-cols-[1.05fr_1fr] bg-white">
      <div className="relative bg-deep text-white overflow-hidden flex flex-col justify-between p-7 lg:p-14 max-lg:min-h-32">
        <div className="flex items-center gap-3 font-semibold tracking-tight text-2xl">
          <img src="/mark.svg" width="42" alt="" />
          AgriFlow
        </div>
        <div className="hidden lg:block mb-[46%]">
          <p className="uppercase tracking-[.22em] text-xs text-lime-200 mb-5">
            Dharti Agri Rentals
          </p>
          <p className="text-[clamp(2rem,3.7vw,4.4rem)] font-semibold tracking-[-.045em] leading-[1.12]">
            Empowering every
            <br />
            farmer. Optimizing
            <br />
            every machine.
          </p>
        </div>
        <div
          aria-hidden
          className="absolute bottom-0 w-full left-0 pointer-events-none max-lg:hidden"
        >
          <Tractor
            className="absolute bottom-[54%] left-[22%] text-lime-100 size-[22%]"
            strokeWidth={1.3}
          />
          <svg viewBox="0 0 700 340" className="w-full">
            <circle cx="555" cy="105" r="70" fill="#f6ce71" />
            <path d="M0 202Q380 190 700 72V340H0Z" fill="#95c183" />
            <path d="M0 121Q440 145 700 300V340H0Z" fill="#488456" />
            <g fill="none" stroke="#b7d38b" strokeWidth="3">
              {Array.from({ length: 12 }, (_, i) => (
                <path
                  key={i}
                  d={
                    "M0 " +
                    (135 + i * 14) +
                    " Q" +
                    (420 - i * 24) +
                    " " +
                    (155 + i * 12) +
                    " " +
                    (760 - i * 57) +
                    " 350"
                  }
                />
              ))}
            </g>
          </svg>
        </div>
      </div>
      <div className="grid place-items-center p-6">
        <div className="max-w-sm w-full">
          <Outlet />
        </div>
      </div>
    </main>
  );
}
