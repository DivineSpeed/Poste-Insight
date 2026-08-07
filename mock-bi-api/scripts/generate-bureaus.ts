// Generates mock-bi-api/src/data/bureaus.json — run once, output checked
// into git (module J: "static, pre-generated JSON... never computed live per
// request"). Re-run manually (`npm run generate:bureaus`) if the office list
// itself needs to change; the server never regenerates this on its own.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { officeIdForIndex, TOTAL_OFFICES } from "./lib/officeArchetypes";

// Tunisia's 24 governorates.
const REGIONS = [
  "Tunis",
  "Ariana",
  "Ben Arous",
  "Manouba",
  "Nabeul",
  "Zaghouan",
  "Bizerte",
  "Béja",
  "Jendouba",
  "Le Kef",
  "Siliana",
  "Kairouan",
  "Kasserine",
  "Sidi Bouzid",
  "Sousse",
  "Monastir",
  "Mahdia",
  "Sfax",
  "Gafsa",
  "Tozeur",
  "Kébili",
  "Gabès",
  "Médenine",
  "Tataouine",
] as const;

// Every 20th office (5 of 100) hasn't been categorized into a region yet —
// exercises API-CONTRACT.md's documented nullable `region` case. Their name
// deliberately doesn't reference a region either, since "uncategorized"
// means the system doesn't have that info yet, not that we're hiding it.
const UNCATEGORIZED_EVERY_N = 20;

interface Bureau {
  id: string;
  name: string;
  region: string | null;
}

function generateBureaus(): Bureau[] {
  const bureaus: Bureau[] = [];
  const officeNumberByRegion = new Map<string, number>();
  let uncategorizedCount = 0;

  for (let i = 1; i <= TOTAL_OFFICES; i++) {
    const id = officeIdForIndex(i);

    if (i % UNCATEGORIZED_EVERY_N === 0) {
      uncategorizedCount += 1;
      bureaus.push({
        id,
        name: `Bureau de Poste (non catégorisé) ${uncategorizedCount}`,
        region: null,
      });
      continue;
    }

    const region = REGIONS[(i - 1) % REGIONS.length];
    const officeNumber = (officeNumberByRegion.get(region) ?? 0) + 1;
    officeNumberByRegion.set(region, officeNumber);

    bureaus.push({ id, name: `Bureau de Poste ${region} ${officeNumber}`, region });
  }

  return bureaus;
}

const bureaus = generateBureaus();
const outputPath = join(__dirname, "..", "src", "data", "bureaus.json");
writeFileSync(outputPath, `${JSON.stringify(bureaus, null, 2)}\n`);
console.log(`Generated ${bureaus.length} bureaus -> ${outputPath}`);
