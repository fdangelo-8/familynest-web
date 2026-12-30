"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button/Button";
import { InstallSheet } from "@/components/ui/InstallSheet/InstallSheet";

/**
 * The invite to add the icon (#148): the same sheet as in Today, in its two
 * forms. Shown only with `?app-installabile=1`; it reads and saves nothing.
 */
export function InstallSection() {
  const [variant, setVariant] = useState<"android" | "ios" | null>(null);
  return (
    <section aria-labelledby="pezzi-app-installabile">
      <h2 className="t-sezione" id="pezzi-app-installabile">
        App installabile (#148)
      </h2>
      <Button variant="secondary" onClick={() => setVariant("android")}>
        Invito Android
      </Button>
      <Button variant="secondary" onClick={() => setVariant("ios")}>
        Invito iPhone
      </Button>
      {variant ? (
        <InstallSheet
          open
          variant={variant}
          onClose={() => setVariant(null)}
          onAdd={async () => setVariant(null)}
        />
      ) : null}
    </section>
  );
}
