"use client";

import { useState } from "react";
import { ChoiceGroup } from "@/components/ui/ChoiceGroup/ChoiceGroup";
import { List, ListRow } from "@/components/ui/List/List";
import { Sheet, SheetFooter } from "@/components/ui/Sheet/Sheet";
import { Toggle } from "@/components/ui/Toggle/Toggle";
import { it } from "./messages/it";
import { countLine, expandedLine, TILE_TITLE } from "./personalize";
import type { HomeTile, LayoutEntry, TileSize } from "./read";

/**
 * The sheet of one box (`og1-16`): «In Oggi» with a switch, «Misura» with two
 * cards, «Annulla» and «Salva». Nothing leaves until «Salva»: closing in any
 * other way changes nothing.
 */
export function TileSheet({
  entry,
  count,
  onSave,
  onClose,
}: {
  entry: LayoutEntry;
  /** The count of the box now, for the line of «Solo il conto» */
  count: number;
  onSave: (enabled: boolean, size: TileSize) => void;
  onClose: () => void;
}) {
  const tile = entry.tile as HomeTile;
  const [enabled, setEnabled] = useState(entry.enabled);
  const [size, setSize] = useState<TileSize>(entry.size);
  const [closing, setClosing] = useState(false);

  return (
    <Sheet
      open
      title={TILE_TITLE[tile]}
      onClose={onClose}
      closeRequested={closing}
      footer={
        <SheetFooter
          cancelLabel={it.sheetCancel}
          onCancel={() => setClosing(true)}
          action={{
            label: it.sheetSave,
            onClick: () => {
              onSave(enabled, size);
              setClosing(true);
            },
          }}
        />
      }
    >
      <div className="foglio-misura">
        <List flush>
          <ListRow
            icon="eye"
            title={it.sheetInToday}
            trailing={
              <Toggle
                checked={enabled}
                onChange={setEnabled}
                aria-label={it.sheetInToday}
              />
            }
          />
        </List>
        <div className="foglio-misura__gruppo">
          {/* Hidden: the radiogroup already carries the name «Misura» */}
          <p className="foglio-misura__etichetta" aria-hidden="true">
            {it.sheetSize}
          </p>
          <ChoiceGroup
            label={it.sheetSize}
            variant="cards"
            value={size}
            onChange={(value) =>
              setSize(value === "count_only" ? "count_only" : "expanded")
            }
            options={[
              {
                value: "expanded",
                title: it.sizeExpanded,
                line: expandedLine(tile),
                icon: "rows-2",
              },
              {
                value: "count_only",
                title: it.sizeCountOnly,
                line: countLine(tile, count),
                icon: "minus",
              },
            ]}
          />
        </div>
      </div>
    </Sheet>
  );
}
