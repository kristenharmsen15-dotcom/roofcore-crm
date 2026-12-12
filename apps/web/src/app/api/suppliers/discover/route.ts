
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

const supplierTypes = [
  "building_materials_store",
  "hardware_store",
  "home_improvement_store",
  "wholesaler",
  "warehouse_store",
];

const supplierNameTerms = [
  "supply",
  "supplies",
  "supplier",
  "suppliers",
  "building materials",
  "construction materials",
  "roofing materials",
  "roofing supply",
  "lumber",
  "timber",
  "insulation",
  "sheet metal",
  "metal supplier",
  "wholesale",
];

const excludedTypes = [
  "restaurant",
  "cafe",
  "bar",
  "liquor_store",
  "grocery_store",
  "supermarket",
  "food_store",
  "convenience_store",
  "bakery",
  "meal_delivery",
  "meal_takeaway",
  "night_club",
  "lodging",
  "hotel",
  "tourist_attraction",
];

export async function POST(request: NextRequest) {
  try {
    const authorization = request.headers.get("authorization");

    if (!authorization?.startsWith("Bearer ")) {
      return NextResponse.json(
        { error: "You must be signed in to search for suppliers." },
        { status: 401 }
      );
    }

    const token = authorization.substring(7);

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
    const query =
      typeof body.query === "string" ? body.query.trim() : "";

    if (query.length < 2 || query.length > 200) {
      return NextResponse.json(
        { error: "Enter a search term between 2 and 200 characters." },
        { status: 400 }
      );
    }

    const googleResponse = await fetch(
      "https://places.googleapis.com/v1/places:searchText",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": googleApiKey,
          "X-Goog-FieldMask": [
            "places.id",
            "places.displayName",
            "places.formattedAddress",
            "places.websiteUri",
            "places.nationalPhoneNumber",
            "places.internationalPhoneNumber",
            "places.googleMapsUri",
            "places.businessStatus",
            "places.types",
            "places.primaryType",
          ].join(","),
        },
        body: JSON.stringify({
          textQuery: query,
          pageSize: 20,
          regionCode: "US",
        }),
        cache: "no-store",
      }
    );

    const googleData = await googleResponse.json();

    if (!googleResponse.ok) {
      console.error("Google Places search failed:", googleData);

      return NextResponse.json(
        { error: "Google supplier search failed. Check your API configuration." },
        { status: 502 }
      );
    }

    const places = googleData.places ?? [];

    const results = places
      .filter((place: {
        displayName?: { text?: string };
        types?: string[];
        primaryType?: string;
      }) => {
        const name = (place.displayName?.text ?? "").toLowerCase();
        const types = place.types ?? [];
        const primaryType = place.primaryType ?? "";

        // Reject clearly unrelated business categories.
        const hasExcludedType = types.some((type: string) =>
          excludedTypes.includes(type)
        );

        if (hasExcludedType) return false;

        // Accept recognised building and trade supplier categories.
        const hasSupplierType = [
          ...types,
          primaryType,
        ].some((type) => supplierTypes.includes(type));

        // Also accept businesses whose names clearly identify
        // them as material suppliers or wholesalers.
        const hasSupplierName = supplierNameTerms.some((term) =>
          name.includes(term)
        );

        return hasSupplierType || hasSupplierName;
      })
      .map((place: {
        id?: string;
        displayName?: { text?: string };
        formattedAddress?: string;
        websiteUri?: string;
        nationalPhoneNumber?: string;
        internationalPhoneNumber?: string;
        googleMapsUri?: string;
        businessStatus?: string;
        types?: string[];
        primaryType?: string;
      }) => ({
        placeId: place.id ?? null,
        name: place.displayName?.text ?? "Unnamed business",
        address: place.formattedAddress ?? null,
        website: place.websiteUri ?? null,
        phone:
          place.internationalPhoneNumber ??
          place.nationalPhoneNumber ??
          null,
        mapsUrl: place.googleMapsUri ?? null,
        businessStatus: place.businessStatus ?? null,
        types: place.types ?? [],
        primaryType: place.primaryType ?? null,
      }));

    return NextResponse.json(
      {
        results,
        totalResults: results.length,
        message:
          results.length === 0
            ? "No likely building or trade suppliers were found. Try a more specific supplier name or search term."
            : null,
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    console.error("Supplier discovery error:", error);

    return NextResponse.json(
      { error: "An unexpected error occurred during supplier discovery." },
      { status: 500 }
    );
  }
}
