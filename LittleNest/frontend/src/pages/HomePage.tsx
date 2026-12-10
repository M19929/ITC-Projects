import { useState } from "react";
import { CategoryBento, ShopByAge, Showcase, TrustStats } from "@/components/home/HomeSections";
import { HeroIntro, HeroVideo } from "@/components/home/HeroVideo";
import { Marquee } from "@/components/home/Marquee";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import { useProducts } from "@/hooks/useCatalog";
import type { AgeGroupId } from "@/types";

export default function HomePage() {
  const [age, setAge] = useState<AgeGroupId | null>(null);
  const all = useProducts({ pageSize: 100 });

  return (
    <>
      <HeroVideo />
      <HeroIntro />
      <Marquee />
      <div className="ln-container flex flex-col gap-16 py-12 sm:gap-20 sm:py-16">
        <ErrorBoundary name="Shop by age">
          <ShopByAge value={age} onChange={setAge} />
        </ErrorBoundary>
        <ErrorBoundary name="Favourites" resetKeys={[age]}>
          <Showcase age={age} />
        </ErrorBoundary>
        <ErrorBoundary name="Categories">
          <CategoryBento products={all.data?.items} />
        </ErrorBoundary>
        <ErrorBoundary name="LittleNest in numbers" fallback="silent">
          <TrustStats products={all.data?.items} />
        </ErrorBoundary>
      </div>
    </>
  );
}
