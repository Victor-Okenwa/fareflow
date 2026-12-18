"use client";

import { useMemo, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowDown01Icon,
  Search01Icon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";

const ENUGU_ZONES = [
  {
    zone: "Enugu East",
    cities: [
      "Abakpa Nike",
      "Emene",
      "New Haven",
      "Trans-Ekulu",
      "Thinkers Corner",
      "Independence Layout",
      "GRA",
      "Ogui",
      "Ugbene",
      "Ugbo Odogwu",
      "Amorji Nike",
      "Ibagwa Nike",
    ],
  },
  {
    zone: "Enugu North",
    cities: [
      "Ogbete",
      "Coal Camp",
      "Asata",
      "Ogui New Layout",
      "Achara Layout",
      "Obiagu",
      "Aguabor",
      "Iva Valley",
    ],
  },
  {
    zone: "Enugu South",
    cities: [
      "Uwani",
      "Gariki",
      "Awkunanaw",
      "Maryland",
      "Idaw River",
      "Amechi",
      "Ugwuaji",
      "Obeagu",
      "Agbani Road",
    ],
  },
  {
    zone: "Nsukka",
    cities: [
      "Nsukka Town",
      "Odenigbo",
      "Onuiyi",
      "Obollo-Afor",
      "Ede-Oballa",
      "Obukpa",
      "Lejja",
      "Orba",
    ],
  },
  {
    zone: "Udi / Ezeagu",
    cities: [
      "9th Mile Corner",
      "Ngwo",
      "Udi",
      "Eke",
      "Oji River",
      "Aguobu-Owa",
      "Ezeagu",
    ],
  },
  {
    zone: "Awgu / Agbani",
    cities: ["Agbani", "Awgu", "Ndeaboh", "Nenwe", "Owelli", "Mgbowo"],
  },
] as const;

interface StationCityComboboxProps {
  id?: string;
  name?: string;
  defaultValue?: string;
  placeholder?: string;
}

export function StationCityCombobox({
  id,
  name = "stationCity",
  defaultValue = "",
  placeholder = "Select city / area...",
}: StationCityComboboxProps) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(defaultValue);
  const [query, setQuery] = useState("");

  const filteredZones = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return ENUGU_ZONES;
    return ENUGU_ZONES.map((group) => ({
      zone: group.zone,
      cities: group.cities.filter(
        (city) =>
          city.toLowerCase().includes(q) ||
          group.zone.toLowerCase().includes(q)
      ),
    })).filter((group) => group.cities.length > 0);
  }, [query]);

  return (
    <div className="w-full">
      <input type="hidden" name={name} value={value} />
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={
            <Button
              id={id}
              type="button"
              variant="outline"
              role="combobox"
              aria-expanded={open}
              className="h-9 w-full justify-between px-3 text-left text-xs font-normal"
            />
          }
        >
          <span className={cn(!value && "text-muted-foreground")}>
            {value || placeholder}
          </span>
          <HugeiconsIcon
            icon={ArrowDown01Icon}
            strokeWidth={2}
            className="size-3.5 shrink-0 opacity-60"
          />
        </PopoverTrigger>
        <PopoverContent
          align="start"
          className="w-[var(--anchor-width)] min-w-64 p-2"
        >
          <div className="relative mb-2">
            <HugeiconsIcon
              icon={Search01Icon}
              strokeWidth={2}
              className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search city or zone..."
              className="h-8 pl-8 text-xs"
            />
          </div>
          <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
            {filteredZones.length === 0 ? (
              <p className="py-4 text-center text-xs text-muted-foreground">
                No matching city found.
              </p>
            ) : (
              filteredZones.map((group) => (
                <div key={group.zone}>
                  <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {group.zone}
                  </p>
                  <div className="space-y-0.5">
                    {group.cities.map((city) => {
                      const selected = value === city;
                      return (
                        <button
                          key={`${group.zone}-${city}`}
                          type="button"
                          onClick={() => {
                            setValue(city);
                            setOpen(false);
                          }}
                          className={cn(
                            "flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-xs transition-colors hover:bg-accent hover:text-accent-foreground",
                            selected && "bg-accent font-medium"
                          )}
                        >
                          <span>{city}</span>
                          {selected && (
                            <HugeiconsIcon
                              icon={Tick02Icon}
                              strokeWidth={2}
                              className="size-3.5 text-primary"
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
