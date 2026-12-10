import { Compass } from "lucide-react";
import { paths } from "@/app/paths";
import { ButtonLink } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/Primitives";

export default function NotFoundPage() {
  return (
    <div className="ln-container py-16">
      <EmptyState
        icon={<Compass className="size-7" />}
        title="This page wandered off"
        body="The link may be old or mistyped. Let's get you back to the nest."
        action={<ButtonLink to={paths.home}>Go home</ButtonLink>}
      />
    </div>
  );
}
