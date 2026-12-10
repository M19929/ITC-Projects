import { Baby, GitCompareArrows, Heart, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { paths } from "@/app/paths";
import { AssistantChat, AssistantMark } from "@/components/assistant/AssistantChat";
import SplitText from "@/components/reactbits/SplitText";
import { Card } from "@/components/ui/Primitives";

const TIPS = [
  { icon: Baby, title: "Knows your child", body: "Uses the age and interests from your profile, or the age you type." },
  { icon: ShieldCheck, title: "Safety first", body: "Never suggests small parts under 3, and flags anything outside the age range." },
  { icon: Heart, title: "Save or buy", body: "Add picks to your cart or wishlist right from the chat." },
  { icon: GitCompareArrows, title: "Compare", body: "Send two or three picks to the comparison table for an AI summary." },
];

export default function AssistantPage() {
  return (
    <div className="ln-container py-8 sm:py-12">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-8">
        <div className="min-w-0">
          <p className="mb-1.5 text-xs font-bold uppercase tracking-[0.2em] text-brand">AI shopping assistant</p>
          <h1 className="mb-6 text-4xl sm:text-5xl">
            <SplitText text="Ask, and we'll find the right fit" tag="span" className="inline" />
          </h1>
          <Card padded={false} className="overflow-hidden">
            <div className="flex items-center gap-2 border-b border-line bg-brand px-5 py-3 font-display text-lg text-white">
              <AssistantMark />
            </div>
            <AssistantChat variant="page" />
          </Card>
        </div>
        <aside className="flex flex-col gap-3 lg:pt-[5.5rem]">
          {TIPS.map((t) => (
            <Card key={t.title} className="flex gap-3 p-4 sm:p-5">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-brand-mist text-brand">
                <t.icon className="size-5" aria-hidden />
              </span>
              <div>
                <p className="font-bold">{t.title}</p>
                <p className="text-sm text-ink-soft">{t.body}</p>
              </div>
            </Card>
          ))}
          <p className="px-1 text-xs text-ink-soft">
            Prefer to browse? <Link to={paths.shop} className="font-semibold text-brand hover:underline">Open the shop</Link>.
          </p>
        </aside>
      </div>
    </div>
  );
}
