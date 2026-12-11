import { requireSection } from "@/lib/auth";
import { query } from "@/lib/db";
import { machines } from "@/lib/data";
import { readVisual } from "@/lib/themes";
import { PageHeader } from "@/components/ui";
import { AdsManager, type Ad } from "./AdsManager";
import { blobMode } from "@/lib/blob";

export default async function AnunciosPage() {
  await requireSection("anuncios");
  const [ads, ms] = await Promise.all([
    query<Ad>("SELECT id, kind, url, title, duration_s, active, slot FROM ads ORDER BY sort, id"),
    machines(),
  ]);
  const idle = ms[0] ? readVisual(ms[0].ui).idleSeconds : 45;
  return (
    <>
      <PageHeader
        title="Anuncios"
        subtitle={`Imágenes y vídeos que se muestran a pantalla completa cuando nadie toca la máquina (tras ${idle} s; se cambia en App visual). Van rotando en este orden.`}
      />
      <AdsManager ads={ads} blobEnabled={blobMode()} />
    </>
  );
}
