import { NextRequest, NextResponse } from "next/server";
import { extractFromUrl } from "@/lib/extractor/index";

export async function GET(req: NextRequest) {
  const url = req.nextUrl.searchParams.get("url");

  if (!url) {
    return NextResponse.json({ error: "Missing url query parameter" }, { status: 400 });
  }

  try {
    new URL(url);
  } catch {
    return NextResponse.json({ error: "Invalid url" }, { status: 400 });
  }

  const result = await extractFromUrl(url);

  if (!result.success) {
    return NextResponse.json(
      { error: result.error, reason: result.reason },
      { status: 422 }
    );
  }

  return NextResponse.json(result.facets);
}
