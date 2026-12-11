
import { NextResponse } from "next/server";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

type CookieToSet = {
  name: string;
  value: string;
  options: CookieOptions;
};

type InviteBody = {
  company_id?: unknown;
  email?: unknown;
  full_name?: unknown;
  employee_number?: unknown;
  role?: unknown;
};

const allowedRoles = ["admin", "manager", "supervisor", "worker"];

export async function POST(request: Request) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return NextResponse.json(
      { error: "Server Supabase configuration is incomplete." },
      { status: 500 }
    );
  }

  try {
    // Verify the signed-in user using their session cookies.
    const cookieStore = await cookies();

    const supabase = createServerClient(supabaseUrl, anonKey, {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (values: CookieToSet[]) =>
          values.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          ),
      },
    });

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "You must be signed in to invite employees." },
        { status: 401 }
      );
    }

    // Validate the submitted information.
    const body = (await request.json().catch(() => null)) as InviteBody | null;

    const companyId =
      typeof body?.company_id === "string" ? body.company_id : "";

    const email =
      typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";

    const fullName =
      typeof body?.full_name === "string" ? body.full_name.trim() : "";

    const employeeNumber =
      typeof body?.employee_number === "string"
        ? body.employee_number.trim()
        : "";

    const role = typeof body?.role === "string" ? body.role : "";

    const uuidPattern =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

    if (!uuidPattern.test(companyId)) {
      return NextResponse.json(
        { error: "A valid company must be selected." },
        { status: 400 }
      );
    }

    if (
      !email ||
      email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ) {
      return NextResponse.json(
        { error: "Enter a valid employee email address." },
        { status: 400 }
      );
    }

    if (!fullName || fullName.length > 150) {
      return NextResponse.json(
        { error: "Enter an employee name (maximum 150 characters)." },
        { status: 400 }
      );
    }

    if (employeeNumber.length > 50) {
      return NextResponse.json(
        { error: "Employee numbers cannot exceed 50 characters." },
        { status: 400 }
      );
    }

    if (!allowedRoles.includes(role)) {
      return NextResponse.json(
        { error: "The selected employee role is not permitted." },
        { status: 400 }
      );
    }

    // Confirm that the requester is an active owner or administrator
    // of the company receiving the employee.
    const { data: membership, error: membershipError } = await supabase
      .from("company_memberships")
      .select("role")
      .eq("company_id", companyId)
      .eq("user_id", user.id)
      .eq("active", true)
      .maybeSingle();

    if (membershipError || !membership) {
      return NextResponse.json(
        { error: "You do not have access to this company." },
        { status: 403 }
      );
    }

    if (!["owner", "admin"].includes(membership.role)) {
      return NextResponse.json(
        { error: "Only company owners and administrators can invite employees." },
        { status: 403 }
      );
    }

    if (role === "admin" && membership.role !== "owner") {
      return NextResponse.json(
        { error: "Only company owners can invite administrators." },
        { status: 403 }
      );
    }

    // This privileged client is used only on the server.
    const admin = createAdminClient(supabaseUrl, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

   
    // Check whether the employee number is already being used
    // within this company before sending an invitation.
    if (employeeNumber) {
      const { data: duplicateNumber, error: numberError } = await admin
        .from("company_memberships")
        .select("id")
        .eq("company_id", companyId)
        .eq("employee_number", employeeNumber)
        .maybeSingle();

    if (numberError) {
  console.error("Employee number check failed:", numberError);

  return NextResponse.json(
    {
      error: "Unable to verify the employee number.",
      details: numberError.message,
      code: numberError.code,
    },
    { status: 500 }
  );
}

      if (duplicateNumber) {
        return NextResponse.json(
          { error: "That employee number is already in use in this company." },
          { status: 409 }
        );
      }
    }

    // Find an existing RoofCore/Supabase account.
    let existingUser = null;

for (let page = 1; ; page++) {
  const { data, error } = await admin.auth.admin.listUsers({
    page,
    perPage: 1000,
  });

  if (error) {
    return NextResponse.json(
      { error: "Unable to check existing employee accounts." },
      { status: 500 }
    );
  }

  const match = data.users.find(
    (candidate) => candidate.email?.toLowerCase() === email
  );

  if (match) {
    existingUser = match;
    break;
  }

  if (data.users.length < 1000) {
    break;
  }
}

    let employeeUserId: string;
    let isNewAccount = false;

    if (existingUser) {
      employeeUserId = existingUser.id;

      // Do not add the same account to the same company twice.
      const { data: existingMembership, error: existingMembershipError } =
        await admin
          .from("company_memberships")
          .select("id")
          .eq("company_id", companyId)
          .eq("user_id", employeeUserId)
          .maybeSingle();

      if (existingMembershipError) {
        return NextResponse.json(
          { error: "Unable to check the employee's existing membership." },
          { status: 500 }
        );
      }

      if (existingMembership) {
        return NextResponse.json(
          { error: "This person is already a member of this company." },
          { status: 409 }
        );
      }
    } else {
      // Create a new account and send its invitation.
      const redirectTo = new URL(
  "/auth/callback?next=/auth/set-password",
  request.url
).toString();

      const { data: invitation, error: invitationError } =
        await admin.auth.admin.inviteUserByEmail(email, {
          data: {
            full_name: fullName,
          },
          redirectTo,
        });

      if (invitationError || !invitation.user) {
        return NextResponse.json(
          {
            error:
              invitationError?.message ??
              "Supabase could not create the employee invitation.",
          },
          { status: 400 }
        );
      }

      employeeUserId = invitation.user.id;
      isNewAccount = true;
    }

    // Add the employee to the selected company.
    const { error: insertError } = await admin
      .from("company_memberships")
      .insert({
        company_id: companyId,
        user_id: employeeUserId,
        employee_number: employeeNumber || null,
        role,
        active: true,
      });

    if (insertError) {
      // Only delete an account created by this request.
      // Never delete an employee's pre-existing account.
      if (isNewAccount) {
        await admin.auth.admin.deleteUser(employeeUserId);
      }

      if (insertError.code === "23505") {
        return NextResponse.json(
          { error: "The employee number or company membership is already in use." },
          { status: 409 }
        );
      }

      return NextResponse.json(
        {
          error:
            "The employee account was found or created, but the company membership could not be saved. " +
            insertError.message,
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: isNewAccount
        ? `Invitation sent to ${email}.`
        : `${fullName} has been added to this company using their existing RoofCore account.`,
    });

    return NextResponse.json({
      success: true,
      message: `Invitation sent to ${email}.`,
    });
  } catch (error) {
    console.error("Employee invitation error:", error);

    return NextResponse.json(
      { error: "An unexpected error occurred while inviting the employee." },
      { status: 500 }
    );
  }
}
