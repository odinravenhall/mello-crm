import { Hammer } from "lucide-react";
import { IconBox } from "./brand";

/** Écran pas encore construit : titre, ce qu'il fera, et l'étape du plan où il arrive. */
export function Soon({ eyebrow, title, what, step }: { eyebrow: string; title: string; what: string; step: string }) {
  return (
    <div className="mx-auto flex w-full flex-col gap-5 px-4 py-6 md:px-8 md:py-8">
      <div>
        <p className="sq-eyebrow">{eyebrow}</p>
        <h1 className="sq-h1 mt-1">{title}</h1>
      </div>
      <div className="sg-card">
        <div className="flex items-start gap-4">
          <IconBox size={40} tone="var(--sg-acc-soft)"><Hammer className="size-[18px]" /></IconBox>
          <div className="min-w-0">
            <p className="sg-card-title">En construction</p>
            <p className="mt-1.5 text-[13.5px] leading-relaxed" style={{ color: "var(--sg-mute)" }}>{what}</p>
            <p className="mt-3 text-[12px] font-semibold" style={{ color: "var(--sg-acc-soft)" }}>{step}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
