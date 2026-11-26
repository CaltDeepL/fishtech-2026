// よく出る組み合わせの説明文の下書きを、あらかじめ Gemini で作って src/data/description-drafts.json に書く。
// 実行は web/ で。GEMINI_API_KEY は環境変数で渡す（Node の --env-file が使える）。
//   node --experimental-strip-types scripts/pregenerate-drafts.ts --dry-run   組み合わせだけ表示（API を呼ばない）
//   node --experimental-strip-types scripts/pregenerate-drafts.ts             未作成の分だけ生成
//   node --experimental-strip-types scripts/pregenerate-drafts.ts --force     作成済みも作り直す
// 作ったあとは、JSON を人が読んで、入力にない事実（天然・今朝獲れなど）がないか確かめてからコミットする
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  generateDraft,
  type DraftInput,
  type DraftResult,
} from "../api/_lib/draft.ts";
import { draftKey } from "../src/lib/draftKey.ts";
import { METHODS } from "../src/lib/lot.ts";

// 出品者が打ちそうな呼び名で書く（キーは入力と一致したときだけ当たる）。単価の高い石川の魚を中心に選んだ。入れ替えてよい
export const PRESET_SPECIES = [
  "ノドグロ",
  "ブリ",
  "ヒラメ",
  "マダイ",
  "アマエビ",
  "ケンサキイカ",
  "トラフグ",
  "ボタンエビ",
] as const;
const ORIGIN = "石川県"; // 出品画面の初期値

export function presetInputs(): DraftInput[] {
  return PRESET_SPECIES.flatMap((species) =>
    METHODS.map((method) => ({ species, method, origin: ORIGIN })),
  );
}

const OUT = fileURLToPath(
  new URL("../src/data/description-drafts.json", import.meta.url),
);
const WAIT_MS = 4000; // 無料枠の毎分の上限に当たらないよう間をあける
const TIMEOUT_MS = 30_000; // 事前生成は急がないので、実行時（5 秒）より長く待つ
const ATTEMPTS = 3;
// 連続でこの件数だけ失敗したら止める（429＝無料枠の上限のとき、続けても上限を使い切るだけ）
const MAX_CONSECUTIVE_FAILURES = 2;
const RETRY_WAIT_MS = 8000; // 503（混雑）やタイムアウトは、少し置けば通ることが多い

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Gemini の下書きが得られるまで、最大 attempts 回やり直す。得られなければ最後の結果を返す
export async function generateWithRetry(
  generate: () => Promise<DraftResult>,
  { attempts = ATTEMPTS, waitMs = RETRY_WAIT_MS, wait = sleep } = {},
): Promise<DraftResult> {
  let result = await generate();
  for (let i = 1; i < attempts && result.source !== "gemini"; i++) {
    await wait(waitMs);
    result = await generate();
  }
  return result;
}

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const force = process.argv.includes("--force");
  const existing: Record<string, string> = JSON.parse(
    readFileSync(OUT, "utf8"),
  );
  const todo = presetInputs().filter(
    (i) => force || !existing[draftKey(i.species, i.method, i.origin)],
  );
  console.log(
    `組み合わせ ${presetInputs().length} 件のうち、生成するのは ${todo.length} 件`,
  );
  if (dryRun) {
    for (const i of todo) console.log(draftKey(i.species, i.method, i.origin));
    return;
  }

  if (!process.env.GEMINI_API_KEY) {
    // 1 件ずつ待って全部失敗する前に止める
    console.error(
      "GEMINI_API_KEY が読めていません。環境変数か --env-file の中身（名前・値が空でないか・引用符や空白）を確かめてください",
    );
    process.exitCode = 1;
    return;
  }

  const failed: string[] = [];
  let streak = 0;
  for (const input of todo) {
    const key = draftKey(input.species, input.method, input.origin);
    // 同梱するのは Gemini の下書きだけ。groq や定型文に落ちたものは入れない（groq のキーは渡さない）
    const result = await generateWithRetry(() =>
      generateDraft("gemini", input, {
        fetchFn: fetch,
        env: {
          GEMINI_API_KEY: process.env.GEMINI_API_KEY,
          GEMINI_MODEL: process.env.GEMINI_MODEL,
        },
        timeoutMs: TIMEOUT_MS,
      }),
    );
    if (result.source === "gemini") {
      existing[key] = result.text;
      streak = 0;
      console.log(`OK   ${key}`);
    } else {
      failed.push(key);
      streak++;
      console.log(`失敗 ${key}`);
    }
    // 途中で止めても、できた分は残す
    writeFileSync(OUT, JSON.stringify(existing, null, 2) + "\n");
    if (streak >= MAX_CONSECUTIVE_FAILURES) {
      console.log(
        `${streak} 件続けて失敗したので止めます。上のログが HTTP 429 なら無料枠の上限です。` +
          "時間をおいて（毎分の上限なら数分、1 日の上限なら翌日）もう一度実行してください。できた分は保存済みです",
      );
      process.exitCode = 1;
      return;
    }
    await sleep(WAIT_MS);
  }
  if (failed.length > 0) {
    console.log(
      `失敗 ${failed.length} 件。もう一度実行すると、未作成の分だけ作り直す`,
    );
    process.exitCode = 1;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
