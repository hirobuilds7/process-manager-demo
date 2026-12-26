// OpenNext（Cloudflare Workers アダプタ）の最小構成
// 公式（https://developers.cloudflare.com/workers/framework-guides/web-apps/opennext/）の最小形。
// ISR・増分キャッシュ（R2 など）は使わない。全ページが SSR か静的で、ISR を使うルートが無い。
//   必要になったら incrementalCache: r2IncrementalCache を足す（R2 バケットの作成が要る）
import { defineCloudflareConfig } from "@opennextjs/cloudflare";

export default defineCloudflareConfig();
