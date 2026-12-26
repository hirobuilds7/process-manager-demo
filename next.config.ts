import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  agentRules: false, // next dev が AGENTS.md と CLAUDE.md を作らないようにする
};

export default nextConfig;

// Cloudflare Workers（OpenNext）向け＝`next dev` 中に Cloudflare のバインディングを使えるようにする。
// 公式手順: https://opennext.js.org/cloudflare/get-started
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";
initOpenNextCloudflareForDev();
