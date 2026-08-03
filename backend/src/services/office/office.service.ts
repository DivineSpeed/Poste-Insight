import { getOffices } from "../../clients/biApi/client";
import { prisma } from "../../lib/prisma";

export async function syncOfficesFromBiApi(): Promise<void> {
  const offices = await getOffices();

  await Promise.all(
    offices.map((office) =>
      prisma.office.upsert({
        where: { id: office.id },
        create: office,
        update: { name: office.name, region: office.region },
      }),
    ),
  );
}
