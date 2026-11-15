import { LotForm } from "@/components/LotForm";
import { insertLot } from "@/lib/lots";
import { supabase } from "@/lib/supabase";

function App() {
  // import した値はコールバックの中で null の絞り込みが効かないので、ローカルの const に取る
  const client = supabase;
  return (
    <main className="mx-auto flex min-h-svh max-w-md flex-col gap-6 p-4">
      <h1 className="text-2xl font-bold">FishTech 競り下げ</h1>
      <section className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold">出品する</h2>
        {client ? (
          <LotForm onSubmit={(row) => insertLot(client, row)} />
        ) : (
          <p role="alert" className="text-sm text-destructive">
            接続先が未設定です（VITE_SUPABASE_URL と VITE_SUPABASE_ANON_KEY
            を設定してください）
          </p>
        )}
      </section>
    </main>
  );
}

export default App;
