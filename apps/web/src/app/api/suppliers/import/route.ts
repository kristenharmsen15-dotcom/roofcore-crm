
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const authorization = request.headers.get("authorization");

    if (!authorization?.startsWith("Bearer ")) {
      return NextResponse.json(
        { error: "You must be signed in to import suppliers." },
        { status: 401 }
      );
    }

    const token = authorization.substring(7);
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (!supabaseUrl || !supabaseAnonKey) {
      return NextResponse.json(
        { error: "Server configuration is incomplete." },
        { status: 500 }
      );
    }

    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser(token);

    if (authError || !user) {
      return NextResponse.json(
        { error: "Your session is invalid. Please sign in again." },
        { status: 401 }
      );
    }

    const { data: membership, error: membershipError } = await supabase
      .from("company_memberships")
      .select("company_id")
      .eq("user_id", user.id)
      .eq("active", true)
      .limit(1)
      .maybeSingle();

    if (membershipError || !membership) {
      return NextResponse.json(
        { error: "You do not have an active company membership." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const suppliers = Array.isArray(body.suppliers) ? body.suppliers : [];

    if (suppliers.length === 0 || suppliers.length > 10) {
      return NextResponse.json(
        { error: "Select between 1 and 10 suppliers." },
        { status: 400 }
      );
    }

    const placeIds = [
      ...new Set(
        suppliers
          .map((supplier: { placeId?: unknown }) =>
            typeof supplier?.placeId === "string"
              ? supplier.placeId.trim()
              : ""
          )
          .filter((placeId: string) => placeId.length > 0)
      ),
    ];

    if (placeIds.length === 0) {
      return NextResponse.json(
        { error: "No valid Google Place IDs were provided." },
        { status: 400 }
      );
    }

    const records = placeIds.map((placeId) => ({
      company_id: membership.company_id,
      google_place_id: placeId,
      status: "pending",
    }));

    const { data: queued, error: insertError } = await supabase
      .from("supplier_discovery")
      .upsert(records, {
        onConflict: "company_id,google_place_id",
        ignoreDuplicates: true,
      })
      .select("id, google_place_id, status");

    if (insertError) {
      console.error("Supplier discovery import failed:", insertError);

      return NextResponse.json(
        { error: "Unable to save the selected suppliers for review." },
        { status: 500 }
      );
    }

    const queuedCount = queued?.length ?? 0;
    const skippedCount = placeIds.length - queuedCount;

    return NextResponse.json({
      message: `${queuedCount} supplier(s) added to your discovery queue.`,
      queuedCount,
      skippedCount,
    });
  } catch (error) {
    console.error("Supplier discovery import error:", error);

    return NextResponse.json(
      { error: "An unexpected error occurred during supplier discovery import." },
      { status: 500 }
    );
  }
}
