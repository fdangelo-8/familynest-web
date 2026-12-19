import { NewsSkeleton } from "@/components/impostazioni/NewsSkeleton";
import { it } from "@/lib/i18n/messages/it";

export default function Loading() {
  return (
    <>
      <h1 className="impostazioni__titolo">{it.news.title}</h1>
      <NewsSkeleton />
    </>
  );
}
