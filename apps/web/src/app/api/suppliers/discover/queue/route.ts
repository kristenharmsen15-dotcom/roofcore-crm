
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

    const queueId = request.nextUrl.searchParams.get("id");

    if (!queueId) {
      return NextResponse.json(
        { error: "A queue item ID is required." },
        { status: 400 }
      );
    }

    const { data: queueItem, error: queueError } = await supabase
      .from("supplier_discovery")
      .select("id, google_place_id, status")
      .eq("id", queueId)
      .eq("company_id", membership.company_id)
      .maybeSingle();

    if (queueError || !queueItem) {
      return NextResponse.json(
        { error: "Queue item not found." },
        { status: 404 }
      );
    }

    const googleResponse = await fetch(
      `https://places.googleapis.com/v1/places/${encodeURIComponent(
        queueItem.google_place_id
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
          ].join(","),
        },
        cache: "no-store",
      }
    );

    const googleData = await googleResponse.json();

    if (!googleResponse.ok) {
      console.error("Google Places details failed:", googleData);

      return NextResponse.json(
        { error: "Unable to retrieve the latest supplier details." },
        { status: 502 }
      );
    }

    return NextResponse.json(
      {
        queueItem: {
          id: queueItem.id,
          status: queueItem.status,
        },
        supplier: {
          placeId: googleData.id ?? null,
          name: googleData.displayName?.text ?? "Unnamed business",
          address: googleData.formattedAddress ?? null,
          website: googleData.websiteUri ?? null,
          phone:
            googleData.internationalPhoneNumber ??
            googleData.nationalPhoneNumber ??
            null,
          mapsUrl: googleData.googleMapsUri ?? null,
          businessStatus: googleData.businessStatus ?? null,
        },
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    console.error("Supplier queue details error:", error);

    return NextResponse.json(
      { error: "An unexpected error occurred." },
      { status: 500 }
    );
  }
}


export async function POST(request: NextRequest) {
  try {
    const authorization = request.headers.get("authorization");

    if (!authorization?.startsWith("Bearer ")) {
      return NextResponse.json(
        { error: "You must be signed in." },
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
    const queueId = body.id;
    const status = body.status;

    if (
      typeof queueId !== "string" ||
      !["approved", "rejected"].includes(status)
    ) {
      return NextResponse.json(
        { error: "Invalid queue item or review status." },
        { status: 400 }
      );
    }

    const { data: queueItem, error: queueError } = await supabase
      .from("supplier_discovery")
      .select("id, google_place_id, status, supplier_id")
      .eq("id", queueId)
      .eq("company_id", membership.company_id)
      .maybeSingle();

    if (queueError || !queueItem) {
      return NextResponse.json(
        { error: "Discovery record not found." },
        { status: 404 }
      );
    }

    if (queueItem.status === "imported" && queueItem.supplier_id) {
      return NextResponse.json({
        message: "Supplier has already been imported.",
        item: queueItem,
      });
    }

    if (queueItem.status !== "pending") {
      return NextResponse.json(
        { error: "This discovery record has already been reviewed." },
        { status: 400 }
      );
    }

    if (status === "rejected") {
      const { data, error: rejectError } = await supabase
        .from("supplier_discovery")
        .update({
          status: "rejected",
          reviewed_by: user.id,
          reviewed_at: new Date().toISOString(),
        })
        .eq("id", queueId)
        .eq("company_id", membership.company_id)
        .eq("status", "pending")
        .select("id, status, reviewed_at")
        .maybeSingle();

      if (rejectError || !data) {
        return NextResponse.json(
          { error: "Unable to reject this supplier." },
          { status: 400 }
        );
      }

      return NextResponse.json({
        message: "Supplier rejected.",
        item: data,
      });
    }

    // Check whether this Google business already exists.
    const { data: existingSupplier, error: existingError } = await supabase
      .from("suppliers")
      .select("id")
      .eq("company_id", membership.company_id)
      .eq("google_place_id", queueItem.google_place_id)
      .maybeSingle();

    if (existingError) {
      return NextResponse.json(
        { error: "Unable to check existing suppliers." },
        { status: 500 }
      );
    }

    let supplierId = existingSupplier?.id;

    // Create the supplier if it does not already exist.
    if (!supplierId) {
      const supplierNumber = "SUP-" + Date.now().toString().slice(-8);

      const { data: newSupplier, error: insertError } = await supabase
        .from("suppliers")
        .insert({
          company_id: membership.company_id,
          supplier_number: supplierNumber,
          name: "New Google Supplier",
          supplier_type: "General",
          google_place_id: queueItem.google_place_id,
          is_preferred: false,
          active: true,
          address: {},
        })
        .select("id")
        .single();

      if (insertError || !newSupplier) {
        console.error("Supplier import failed:", insertError);

        return NextResponse.json(
          { error: "Unable to create the supplier record." },
          { status: 500 }
        );
      }

      supplierId = newSupplier.id;
    }

    // Mark the discovery record as imported.
    const { data: updatedItem, error: updateError } = await supabase
      .from("supplier_discovery")
      .update({
        status: "imported",
        supplier_id: supplierId,
        reviewed_by: user.id,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", queueId)
      .eq("company_id", membership.company_id)
      .eq("status", "pending")
      .select("id, status, supplier_id, reviewed_at")
      .maybeSingle();

    if (updateError || !updatedItem) {
      console.error("Discovery queue update failed:", updateError);

      return NextResponse.json(
        {
          error:
            "The supplier was created, but the discovery record could not be updated. Please contact support before retrying.",
          supplierId,
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      message: "Supplier approved and added to your Supplier Directory.",
      item: updatedItem,
      supplierId,
    });
  } catch (error) {
    console.error("Supplier queue approval error:", error);

    return NextResponse.json(
      { error: "An unexpected error occurred." },
      { status: 500 }
    );
  }
}


