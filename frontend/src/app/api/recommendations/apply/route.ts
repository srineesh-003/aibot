import { NextResponse } from "next/server";
import { applyRecommendationInDb, getBrandById } from "@/lib/db";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { brandId?: string; recId: string };
    if (!body.recId) {
      return NextResponse.json(
        { ok: false, error: "recId is required." },
        { status: 400 }
      );
    }
    const brand = getBrandById(body.brandId);
    const res = applyRecommendationInDb(brand.id, body.recId);
    if (!res) {
      return NextResponse.json(
        { ok: false, error: "Recommendation not found." },
        { status: 404 }
      );
    }
    return NextResponse.json({ ok: true, ...res });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Failed to apply recommendation.",
      },
      { status: 500 }
    );
  }
}
