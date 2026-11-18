import App from "@/App";
import { FishPage } from "@/components/FishPage";
import { parseLotId } from "@/lib/route";

// QR の URL（/?lot=<id>）なら消費者版。それ以外は業者版。
// ?lot= があるときは、id が不正でも業者版に落とさない（購入・出品の部品を出さない）
export function Root({ search }: { search: string }) {
  const route = parseLotId(search);
  if (route.kind === "none") return <App />;
  return <FishPage lotId={route.kind === "lot" ? route.id : null} />;
}
