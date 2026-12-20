import { Outlet } from "react-router-dom";
import { Tractor } from "lucide-react";
import { LanguageSwitcher } from "@/components/navigation/LanguageSwitcher";
export function AuthLayout() {
  return (
    <main className="min-h-dvh grid lg:grid-cols-[1.08fr_1fr] bg-background">
      <div className="relative bg-deep text-white overflow-hidden flex flex-col justify-between p-6 sm:p-8 lg:p-14 max-lg:min-h-36">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3 font-bold tracking-tight text-2xl">
            <img src="/mark.svg" width="42" alt="" />
            <div>
              <span>KIRAYA</span>
              <span className="block text-[11px] font-medium tracking-widest uppercase text-gold">
                किराया · Dharti Agri Rentals
              </span>
            </div>
          </div>
          <LanguageSwitcher dark />
        </div>
        <div className="hidden lg:block mb-[42%] relative z-10">
          <p className="uppercase tracking-[.22em] text-xs font-semibold text-gold mb-4">
            Dharti Agri Rentals · Malwa Region
          </p>
          <p className="text-[clamp(2rem,3.5vw,4rem)] font-bold tracking-[-.035em] leading-[1.12] text-white">
            Empowering every
            <br />
            farmer. Optimizing
            <br />
            every machine.
          </p>
          <p className="mt-5 text-sm text-[#dce8dc] max-w-md leading-relaxed">
            Kisan Implement Rental, Allocation &amp; Yield Accounting — built
            for rural fleet operations, transparent digital khata, and
            field-verified billing.
          </p>
        </div>
        <div
          aria-hidden
          className="absolute bottom-0 w-full left-0 pointer-events-none max-lg:hidden"
        >
          <Tractor
            className="absolute bottom-[54%] left-[22%] text-[#f6e4b8] size-[21%]"
            strokeWidth={1.4}
          />
          <svg viewBox="0 0 700 340" className="w-full">
            <circle cx="555" cy="105" r="68" fill="#d6a342" opacity="0.92" />
            <path d="M0 202Q380 190 700 72V340H0Z" fill="#7aa66e" />
            <path d="M0 121Q440 145 700 300V340H0Z" fill="#174d38" />
            <g fill="none" stroke="#a6c893" strokeWidth="2.8" opacity="0.85">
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
      <div className="grid place-items-center p-5 sm:p-8">
        <div className="max-w-md w-full panel p-6 sm:p-8">
          <Outlet />
        </div>
      </div>
    </main>
  );
}
