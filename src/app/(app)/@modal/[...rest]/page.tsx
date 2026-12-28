/** Any other address closes the overlay left open by a soft navigation. */
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // Trial for #1136: same line as /calendario (#330).
  await searchParams;
  return null;
}
