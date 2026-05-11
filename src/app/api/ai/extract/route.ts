import { axiosDeepseekWithRetry } from "@/utils/ai-proxy";
import { NextRequest, NextResponse } from "next/server";

const LLM_API_KEY = process.env.LLM_API_KEY || "";

if (!LLM_API_KEY) {
    console.warn("[ai/extract] Missing LLM_API_KEY env var");
}




// -----------------------------
// Handler
// -----------------------------
export async function POST(req: NextRequest) {
    try {
        const { data } = await axiosDeepseekWithRetry(await req.json(), LLM_API_KEY)

        return NextResponse.json(data, { status: 200 });
    } catch (err: any) {
        const message = err?.message || "Unexpected error";
        return NextResponse.json({ error: message }, { status: 400 });
    }
}
