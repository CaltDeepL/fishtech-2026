import App from "@/App";
import { BusinessSettings } from "@/components/BusinessSettings";
import { ConsumerSettings } from "@/components/ConsumerSettings";
import { FishList } from "@/components/FishList";
import { FishPage } from "@/components/FishPage";
import { Home } from "@/components/Home";
import { parseScreen } from "@/lib/route";

// QR の URL（/?lot=<id>）なら消費者版の魚のページ。?view= で業者版・消費者版の一覧、どちらも無ければ入口。
// ?lot= があるときは、id が不正でも業者版に落とさない（購入・出品の部品を出さない）
export function Root({ search }: { search: string }) {
  const screen = parseScreen(search);
  switch (screen.kind) {
    case "home":
      return <Home />;
    case "business":
      return <App />;
    case "consumer":
      return <FishList />;
    case "business-settings":
      return <BusinessSettings />;
    case "consumer-settings":
      return <ConsumerSettings />;
    case "lot":
      return <FishPage lotId={screen.id} />;
    case "invalid":
      return <FishPage lotId={null} />;
  }
}
