
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const authorization = request.headers.get("authorization");

    if (!authorization?.startsWith("Bearer ")) {
      return NextResponse.json(
        { error: "You must be signed in." },
        { status: 401 }
      );
    }

    const token = authorization.substring(7);
    const supplierId = request.nextUrl.searchParams.get("id");

    if (!supplierId) {
      return NextResponse.json(
        { error: "A supplier ID is required." },
        { status: 400 }
      );
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const googleApiKey = process.env.GOOGLE_MAPS_API_KEY;

    if (!supabaseUrl || !supabaseAnonKey || !googleApiKey) {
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
        { error: "Your session is invalid." },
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

    const { data: supplier, error: supplierError } = await supabase
      .from("suppliers")
      .select("id, google_place_id")
      .eq("id", supplierId)
      .eq("company_id", membership.company_id)
      .maybeSingle();

    if (supplierError || !supplier) {
      return NextResponse.json(
        { error: "Supplier not found." },
        { status: 404 }
      );
    }

    if (!supplier.google_place_id) {
      return NextResponse.json(
        { error: "This supplier is not linked to Google Places." },
        { status: 404 }
      );
    }

    const googleResponse = await fetch(
      `https://places.googleapis.com/v1/places/${encodeURIComponent(
        supplier.google_place_id
      )}`,
      {
        headers: {
          "X-Goog-Api-Key": googleApiKey,
          "X-Goog-FieldMask": [
            "id",
            "displayName",
            "formattedAddress",
            "websiteUri",
            "nationalPhoneNumber",
            "internationalPhoneNumber",
            "googleMapsUri",
            "businessStatus",
            "regularOpeningHours",
            "currentOpeningHours",
          ].join(","),
        },
        cache: "no-store",
      }
    );

    const googleData = await googleResponse.json();

    if (!googleResponse.ok) {
      console.error("Google supplier lookup failed:", googleData);

      return NextResponse.json(
        { error: "Unable to retrieve live Google information." },
        { status: 502 }
      );
    }

    return NextResponse.json(
      {
        supplierId: supplier.id,
        google: googleData,
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    console.error("Live supplier details error:", error);

    return NextResponse.json(
      { error: "An unexpected error occurred." },
      { status: 500 }
    );
  }
}
