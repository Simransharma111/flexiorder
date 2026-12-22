import { lazy, Suspense, useEffect, useState } from "react";
import {
  FaHotel,
  FaTrash,
  FaPlus,
  FaUser,
  FaEnvelope,
  FaPhone,
  FaMapMarkerAlt,
  FaPowerOff,
  FaSyncAlt,
  FaTimes,
  FaSignOutAlt,
  FaKey,
  FaUsers,
  FaCalendarAlt,
  FaClock,
  FaRedo,FaCheck,
} from "react-icons/fa";

import api from "../api/axios";
import { useNavigate } from "react-router-dom";
import { clearAuthSession } from "../utils/session.js";

const LocalAdminWorkspace = lazy(() => import("../components/admin/LocalAdminWorkspace"));

const inputClass =
  "w-full rounded-card border border-hairline bg-white px-4 py-3 text-[15px] text-ink placeholder:text-ink-disabled focus:border-brand focus:ring-2 focus:ring-brand/20 disabled:opacity-50";

const labelClass =
  "mb-1.5 block text-sm font-bold text-ink";

const getSubscriptionInfo = (owner) => {
  const plan =
    owner?.subscriptionPlan ||
    "trial";

  const startedAt =
    owner?.subscriptionStartedAt
      ? new Date(
          owner.subscriptionStartedAt
        )
      : null;

  const expiresAt =
    owner?.subscriptionExpiresAt
      ? new Date(
          owner.subscriptionExpiresAt
        )
      : null;

  let daysRemaining = null;
  let status = "not-started";

  if (
    expiresAt &&
    !Number.isNaN(
      expiresAt.getTime()
    )
  ) {
    const now = new Date();

    const difference =
      expiresAt.getTime() -
      now.getTime();

    daysRemaining = Math.ceil(
      difference /
        (1000 * 60 * 60 * 24)
    );

    if (daysRemaining <= 0) {
      status = "expired";
    } else if (
      daysRemaining <= 7
    ) {
      status = "expiring";
    } else {
      status = "active";
    }
  }

  return {
    plan,
    startedAt,
    expiresAt,
    daysRemaining,
    status,
  };
};

const formatSubscriptionDate = (
  date
) => {
  if (!date) {
    return "Not available";
  }

  return date.toLocaleDateString(
    "en-IN",
    {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }
  );
};

const getPlanLabel = (plan) => {
  switch (plan) {
    case "premium":
      return "Premium";

    case "basic":
      return "Basic";

    case "trial":
    default:
      return "Trial";
  }
};

export default function SuperAdminDashboard() {
  const navigate = useNavigate();
  const [showCustomerWorkspace, setShowCustomerWorkspace] = useState(false);

  const [hotels, setHotels] =
    useState([]);

  const [loading, setLoading] =
    useState(true);

  const [actionLoading, setActionLoading] =
    useState(null);

  const [showModal, setShowModal] =
    useState(false);

  const [error, setError] =
    useState("");

  const [modalError, setModalError] =
    useState("");

    const [resetRequests, setResetRequests] = useState([]);
const [requestsLoading, setRequestsLoading] = useState(false);
const [requestActionLoading, setRequestActionLoading] = useState("");
  const [notice, setNotice] =
    useState(null);

  const [formData, setFormData] =
    useState({
      hotelName: "",
      address: "",
      phone: "",
      ownerName: "",
      ownerEmail: "",
      ownerPassword: "",
      subscriptionPlan: "trial",
    });

  const [showStaffModal, setShowStaffModal] =
    useState(false);

  const [staffHotel, setStaffHotel] =
    useState(null);

  const [staff, setStaff] =
    useState([]);

  const [staffLoading, setStaffLoading] =
    useState(false);

  const [showPasswordModal, setShowPasswordModal] =
    useState(false);

  const [passwordResetData, setPasswordResetData] =
    useState(null);

  const [showExtendModal, setShowExtendModal] =
    useState(false);

  const [extendHotel, setExtendHotel] =
    useState(null);

  const [extendDays, setExtendDays] =
    useState("30");

  const [extendPlan, setExtendPlan] =
    useState("");

  // =====================================================
  // FETCH HOTELS
  // =====================================================

  const fetchHotels = async () => {
    try {
      setLoading(true);
      setError("");

      const res =
        await api.get(
          "/admin/hotels"
        );

      const hotelsFromServer =
        res.data?.hotels;

      if (
        Array.isArray(
          hotelsFromServer
        )
      ) {
        setHotels(
          hotelsFromServer
        );
      } else {
        setHotels([]);

        setError(
          "Server returned an invalid hotel list."
        );
      }
    } catch (err) {
      console.error(
        "FETCH HOTELS ERROR:",
        err
      );

      setError(
        err?.response?.data
          ?.message ||
          "Failed to fetch hotels."
      );

      setHotels([]);
    } finally {
      setLoading(false);
    }
  };

  // =====================================================
  // INITIAL LOAD
  // =====================================================

 useEffect(() => {
  fetchHotels();
  fetchPasswordResetRequests();
}, []);
  // =====================================================
  // FORM CHANGE
  // =====================================================

  const handleFormChange = (
    e
  ) => {
    const {
      name,
      value,
    } = e.target;

    if (modalError) {
      setModalError("");
    }

    setFormData(
      (prev) => ({
        ...prev,
        [name]: value,
      })
    );
  };

  // =====================================================
  // RESET FORM
  // =====================================================

  const resetForm = () => {
    setFormData({
      hotelName: "",
      address: "",
      phone: "",
      ownerName: "",
      ownerEmail: "",
      ownerPassword: "",
      subscriptionPlan:
        "trial",
    });

    setModalError("");
  };

  // =====================================================
  // CLOSE CREATE MODAL
  // =====================================================

  const closeModal = () => {
    if (
      actionLoading ===
      "create"
    ) {
      return;
    }

    setShowModal(false);
    resetForm();
  };

  // =====================================================
  // CREATE HOTEL
  // =====================================================

  const createHotel = async () => {
    const hotelName =
      formData.hotelName.trim();

    const ownerName =
      formData.ownerName.trim();

    const ownerEmail =
      formData.ownerEmail.trim();

    const ownerPassword =
      formData.ownerPassword.trim();

    if (!hotelName) {
      setModalError(
        "Please enter hotel name."
      );
      return;
    }

    if (!ownerName) {
      setModalError(
        "Please enter owner name."
      );
      return;
    }

    if (!ownerEmail) {
      setModalError(
        "Please enter owner email."
      );
      return;
    }

    if (!ownerPassword) {
      setModalError(
        "Please enter owner password."
      );
      return;
    }

    if (
      ownerPassword.length < 6
    ) {
      setModalError(
        "Owner password must be at least 6 characters."
      );
      return;
    }

    try {
      setActionLoading(
        "create"
      );

      setModalError("");

      const payload = {
        hotelName,
        address:
          formData.address.trim(),
        phone:
          formData.phone.trim(),
        ownerName,
        ownerEmail,
        ownerPassword,
        subscriptionPlan:
          formData.subscriptionPlan,
      };

      const res =
        await api.post(
          "/admin/create-hotel",
          payload
        );

      if (
        !res.data?.success
      ) {
        throw new Error(
          res.data?.message ||
            "Hotel creation failed."
        );
      }

      await fetchHotels();

      setShowModal(false);

      resetForm();

      setNotice({
        type: "success",
        text:
          "Hotel, owner and subscription created successfully.",
      });
    } catch (err) {
      console.error(
        "CREATE HOTEL ERROR:",
        err
      );

      setModalError(
        err?.response?.data
          ?.message ||
          err?.message ||
          "Failed to create hotel."
      );
    } finally {
      setActionLoading(
        null
      );
    }
  };

  // =====================================================
  // ACTIVATE
  // =====================================================

  const activateHotel = async (
    id
  ) => {
    if (!id) return;

    try {
      setActionLoading(id);

      const res =
        await api.put(
          `/admin/hotels/${id}/activate`
        );

      if (
        res.data?.hotel
      ) {
        setHotels(
          (prev) =>
            prev.map(
              (hotel) =>
                hotel._id === id
                  ? res.data.hotel
                  : hotel
            )
        );
      } else {
        await fetchHotels();
      }
    } catch (err) {
      console.error(
        "ACTIVATE ERROR:",
        err
      );

      setNotice({
        type: "error",
        text:
          err?.response?.data
            ?.message ||
          "Failed to activate hotel.",
      });
    } finally {
      setActionLoading(
        null
      );
    }
  };

  // =====================================================
  // DEACTIVATE
  // =====================================================

  const deactivateHotel =
    async (id) => {
      if (!id) return;

      const confirmed =
        window.confirm(
          "Deactivate this hotel?\n\nThe owner will also lose access."
        );

      if (!confirmed) {
        return;
      }

      try {
        setActionLoading(id);

        const res =
          await api.put(
            `/admin/hotels/${id}/deactivate`
          );

        if (
          res.data?.hotel
        ) {
          setHotels(
            (prev) =>
              prev.map(
                (hotel) =>
                  hotel._id === id
                    ? res.data.hotel
                    : hotel
              )
          );
        } else {
          await fetchHotels();
        }
      } catch (err) {
        console.error(
          "DEACTIVATE ERROR:",
          err
        );

        setNotice({
          type: "error",
          text:
            err?.response?.data
              ?.message ||
            "Failed to deactivate hotel.",
        });
      } finally {
        setActionLoading(
          null
        );
      }
    };

  // =====================================================
  // DELETE HOTEL
  // HOTEL + OWNER + STAFF
  // =====================================================

  const deleteHotel = async (
    id
  ) => {
    if (!id) return;

    const confirmed =
      window.confirm(
        "PERMANENTLY DELETE this hotel, its owner and all staff accounts?\n\nAll owner and staff login accounts linked to this hotel will be deleted.\n\nThis action cannot be undone."
      );

    if (!confirmed) {
      return;
    }

    try {
      setActionLoading(id);

      const res =
        await api.delete(
          `/admin/hotels/${id}`
        );

      setHotels(
        (prev) =>
          prev.filter(
            (hotel) =>
              hotel._id !== id
          )
      );

      setNotice({
        type: "success",
        text:
          res.data?.message ||
          "Hotel, owner and staff deleted successfully.",
      });
    } catch (err) {
      console.error(
        "DELETE HOTEL ERROR:",
        err
      );

      setNotice({
        type: "error",
        text:
          err?.response?.data
            ?.message ||
          "Failed to delete hotel.",
      });
    } finally {
      setActionLoading(
        null
      );
    }
  };

  // =====================================================
  // LOAD STAFF
  // =====================================================

  const openStaffModal = async (
    hotel
  ) => {
    if (!hotel?._id) {
      return;
    }

    try {
      setStaffHotel(hotel);
      setShowStaffModal(true);
      setStaffLoading(true);
      setStaff([]);

      const res =
        await api.get(
          `/admin/hotels/${hotel._id}/staff`
        );

      setStaff(
        Array.isArray(
          res.data?.staff
        )
          ? res.data.staff
          : []
      );
    } catch (err) {
      console.error(
        "FETCH STAFF ERROR:",
        err
      );

      setNotice({
        type: "error",
        text:
          err?.response?.data
            ?.message ||
          "Failed to fetch staff.",
      });

      setShowStaffModal(
        false
      );
    } finally {
      setStaffLoading(
        false
      );
    }
  };

  // =====================================================
  // CLOSE STAFF
  // =====================================================

  const closeStaffModal = () => {
    if (staffLoading) {
      return;
    }

    setShowStaffModal(false);
    setStaffHotel(null);
    setStaff([]);
  };

  // =====================================================
  // RESET PASSWORD
  // =====================================================

  const resetPassword = async (
    user
  ) => {
    if (!user?._id) {
      return;
    }

    const confirmed =
      window.confirm(
        `Reset password for ${user.name || user.email}?\n\nA temporary password will be generated and the user will be required to change it after login.`
      );

    if (!confirmed) {
      return;
    }

    try {
      setActionLoading(
        `password-${user._id}`
      );

      const res =
        await api.post(
          `/admin/users/${user._id}/reset-password`
        );

      if (
        !res.data?.temporaryPassword
      ) {
        throw new Error(
          "Temporary password was not returned by the server."
        );
      }

      setPasswordResetData({
        name:
          user.name ||
          "User",
        email:
          user.email ||
          "",
        role:
          user.role ||
          "",
        temporaryPassword:
          res.data
            .temporaryPassword,
      });

      setShowPasswordModal(
        true
      );
    } catch (err) {
      console.error(
        "RESET PASSWORD ERROR:",
        err
      );

      setNotice({
        type: "error",
        text:
          err?.response?.data
            ?.message ||
          "Failed to reset password.",
      });
    } finally {
      setActionLoading(
        null
      );
    }
  };

  // =====================================================
  // EXTEND SUBSCRIPTION
  // =====================================================

  const openExtendModal = (
    hotel
  ) => {
    setExtendHotel(hotel);

    setExtendDays("30");

    setExtendPlan(
      hotel?.owner
        ?.subscriptionPlan ||
        ""
    );

    setShowExtendModal(
      true
    );
  };

  const closeExtendModal = () => {
    if (
      actionLoading ===
      "extend"
    ) {
      return;
    }

    setShowExtendModal(
      false
    );

    setExtendHotel(null);

    setExtendDays("30");

    setExtendPlan("");
  };

  const extendSubscription =
    async () => {
      if (!extendHotel?._id) {
        return;
      }

      const days =
        Number(extendDays);

      if (
        !Number.isInteger(days) ||
        days <= 0 ||
        days > 3650
      ) {
        setNotice({
          type: "error",
          text:
            "Extension must be between 1 and 3650 days.",
        });

        return;
      }

      try {
        setActionLoading(
          "extend"
        );

        const payload = {
          days,
        };

        if (
          extendPlan &&
          [
            "trial",
            "basic",
            "premium",
          ].includes(
            extendPlan
          )
        ) {
          payload.plan =
            extendPlan;
        }

        await api.put(
          `/admin/hotels/${extendHotel._id}/subscription`,
          payload
        );

        await fetchHotels();

        setShowExtendModal(
          false
        );

        setExtendHotel(null);

        setNotice({
          type: "success",
          text:
            "Subscription extended successfully.",
        });
      } catch (err) {
        console.error(
          "EXTEND SUBSCRIPTION ERROR:",
          err
        );

        setNotice({
          type: "error",
          text:
            err?.response?.data
              ?.message ||
            "Failed to extend subscription.",
        });
      } finally {
        setActionLoading(
          null
        );
      }
    };

  // =====================================================
  // LOGOUT
  // =====================================================

  const handleLogout = () => {
    const confirmed =
      window.confirm(
        "Do you want to logout?"
      );

    if (!confirmed) {
      return;
    }

    clearAuthSession();

    navigate("/", {
      replace: true,
    });
  };



const fetchPasswordResetRequests = async () => {
  try {
    setRequestsLoading(true);

    const response = await api.get(
      "/admin/password-reset-requests"
    );

    setResetRequests(
      Array.isArray(response.data?.requests)
        ? response.data.requests
        : []
    );
  } catch (error) {
    console.error(
      "FETCH PASSWORD RESET REQUESTS ERROR:",
      error
    );

    setNotice({
      type: "error",
      text:
        error.response?.data?.message ||
        "Unable to load password reset requests.",
    });
  } finally {
    setRequestsLoading(false);
  }
};



const approvePasswordReset = async (request) => {
  const requestId = request._id;

  try {
    setRequestActionLoading(requestId);

    const response = await api.put(
      `/admin/password-reset-requests/${requestId}/approve`
    );

    if (
      !response.data?.success ||
      !response.data?.temporaryPassword
    ) {
      throw new Error(
        response.data?.message ||
          "Password reset failed."
      );
    }

    const resetUser = response.data.user;

    // Match the existing manual-reset modal structure.
    setPasswordResetData({
      name: resetUser?.name || "User",
      email: resetUser?.email || "",
      role: resetUser?.role || "",
      temporaryPassword: response.data.temporaryPassword,
    });

    setShowPasswordModal(true);

    await fetchPasswordResetRequests();
  } catch (error) {
    console.error("APPROVE RESET ERROR:", error);

    setNotice({
      type: "error",
      text:
        error.response?.data?.message ||
        error.message ||
        "Unable to approve password reset request.",
    });

    await fetchPasswordResetRequests();
  } finally {
    setRequestActionLoading("");
  }
};


const rejectPasswordReset = async (requestId) => {
  const confirmed = window.confirm(
    "Are you sure you want to reject this password reset request?"
  );

  if (!confirmed) return;

  try {
    setRequestActionLoading(requestId);

    const response = await api.put(
      `/admin/password-reset-requests/${requestId}/reject`
    );

    if (!response.data.success) {
      throw new Error(
        response.data.message || "Request rejection failed"
      );
    }

    await fetchPasswordResetRequests();

    alert("Password reset request rejected.");
  } catch (error) {
    console.error("REJECT RESET ERROR:", error);

    alert(
      error.response?.data?.message ||
      error.message ||
      "Unable to reject password reset request."
    );

    await fetchPasswordResetRequests();
  } finally {
    setRequestActionLoading("");
  }
};

  // =====================================================
  // STATS
  // =====================================================

  const totalHotels =
    hotels.length;

  const activeHotels =
    hotels.filter(
      (hotel) =>
        hotel.isActive !== false
    ).length;

  const inactiveHotels =
    hotels.filter(
      (hotel) =>
        hotel.isActive === false
    ).length;

  const expiredSubscriptions =
    hotels.filter(
      (hotel) =>
        getSubscriptionInfo(
          hotel.owner
        ).status === "expired"
    ).length;

  // =====================================================
  // RENDER
  // =====================================================

  if (showCustomerWorkspace) return <Suspense fallback={<p>Loading customer workspace…</p>}><LocalAdminWorkspace hotels={hotels} directoryError={error} loading={loading} refresh={fetchHotels} onClose={() => setShowCustomerWorkspace(false)} /></Suspense>;

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <div className="mx-auto w-full max-w-6xl p-4 md:p-6">

        {/* HEADER */}

        <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">

          <div>
            <h1 className="text-2xl font-extrabold tracking-tight md:text-3xl">
              Super Admin
            </h1>

            <p className="mt-1 text-sm text-ink-secondary">
              Manage hotels, subscriptions and owner accounts
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5"><button type="button" onClick={() => setShowCustomerWorkspace(true)} className="min-h-11 rounded-card bg-brand px-4 py-3 text-sm font-bold text-white">Customer workspace</button>
            {(import.meta.env.VITE_ADMIN_CUSTOMERS_LIVE === "true" || import.meta.env.VITE_ADMIN_CUSTOMERS_DEMO === "true") && <button type="button" onClick={() => navigate("/superadmin/customers")} className="min-h-11 rounded-card border border-hairline bg-white px-4 text-sm font-bold text-ink">{import.meta.env.VITE_ADMIN_CUSTOMERS_LIVE === "true" ? "Customers" : "Customers · Demo"}</button>}


            <button
              type="button"
              onClick={
                fetchHotels
              }
              disabled={loading}
              className="flex min-h-11 items-center gap-2 rounded-card border border-hairline bg-white px-4 text-sm font-bold text-ink transition hover:bg-subtle disabled:opacity-50"
            >
              <FaSyncAlt
                className={
                  loading
                    ? "animate-spin"
                    : ""
                }
                aria-hidden="true"
              />

              Refresh
            </button>

            <button
              type="button"
              onClick={() =>
                setShowModal(true)
              }
              className="flex min-h-11 items-center gap-2 rounded-card bg-brand px-4 text-sm font-bold text-white transition hover:bg-brand-strong"
            >
              <FaPlus aria-hidden="true" />

              Create Hotel
            </button>

            <button
              type="button"
              onClick={
                handleLogout
              }
              className="flex min-h-11 items-center gap-2 rounded-card border border-status-delayed-line/40 bg-white px-4 text-sm font-bold text-status-delayed-ink transition hover:bg-status-delayed-surface"
            >
              <FaSignOutAlt aria-hidden="true" />

              Logout
            </button>

          </div>
        </div>

        {/* NOTICE */}

        {notice && (
          <div
            role="status"
            className={`mb-5 flex items-start justify-between gap-3 rounded-card border px-4 py-3 text-sm font-semibold ${
              notice.type ===
              "success"
                ? "border-status-ready-line/40 bg-status-ready-surface text-status-ready-ink"
                : "border-status-delayed-line/40 bg-status-delayed-surface text-status-delayed-ink"
            }`}
          >
            {notice.text}

            <button
              type="button"
              onClick={() =>
                setNotice(null)
              }
              aria-label="Dismiss message"
              className="rounded-sm p-0.5 opacity-70 transition hover:opacity-100"
            >
              <FaTimes aria-hidden="true" />
            </button>
          </div>
        )}

        {/* ERROR */}

        {error && (
          <div className="mb-5 rounded-card border border-status-delayed-line/40 bg-status-delayed-surface p-4">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">

              <div role="alert">
                <p className="text-sm font-bold text-status-delayed-ink">
                  Unable to load hotels
                </p>

                <p className="mt-0.5 text-sm text-status-delayed-ink/80">
                  {error}
                </p>
              </div>

              <button
                type="button"
                onClick={
                  fetchHotels
                }
                className="min-h-10 shrink-0 rounded-card border border-status-delayed-line/40 bg-white px-4 text-sm font-bold text-status-delayed-ink transition hover:bg-status-delayed-surface"
              >
                Try Again
              </button>

            </div>
          </div>
        )}

        {/* STATS */}

        <dl className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">

          <div className="rounded-card border border-hairline bg-white p-4 shadow-card">
            <dt className="text-xs font-bold uppercase tracking-wider text-ink-disabled">
              Total Hotels
            </dt>

            <dd className="mt-1.5 text-3xl font-extrabold text-ink">
              {totalHotels}
            </dd>
          </div>

          <div className="rounded-card border-l-4 border-y border-r border-hairline border-l-status-ready-line bg-white p-4 shadow-card">
            <dt className="text-xs font-bold uppercase tracking-wider text-status-ready-ink">
              Active
            </dt>

            <dd className="mt-1.5 text-3xl font-extrabold text-status-ready-ink">
              {activeHotels}
            </dd>
          </div>

          <div className="rounded-card border-l-4 border-y border-r border-hairline border-l-status-delayed-line bg-white p-4 shadow-card">
            <dt className="text-xs font-bold uppercase tracking-wider text-status-delayed-ink">
              Inactive
            </dt>

            <dd className="mt-1.5 text-3xl font-extrabold text-status-delayed-ink">
              {inactiveHotels}
            </dd>
          </div>

          <div className="rounded-card border-l-4 border-y border-r border-hairline border-l-status-delayed-line bg-white p-4 shadow-card">
            <dt className="text-xs font-bold uppercase tracking-wider text-status-delayed-ink">
              Expired Plans
            </dt>

            <dd className="mt-1.5 text-3xl font-extrabold text-status-delayed-ink">
              {expiredSubscriptions}
            </dd>
          </div>

        </dl>


{/* PASSWORD RESET REQUESTS */}
<div className="bg-white rounded-2xl border border-gray-200 p-5 sm:p-6 mb-8">
  <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
    <div>
      <h2 className="text-xl font-bold text-gray-900">
        Password Reset Requests
      </h2>
      <p className="text-sm text-gray-500 mt-1">
        Review and manage owner and staff recovery requests.
      </p>
    </div>

    <div className="flex items-center gap-3">
      <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-800 text-sm font-semibold">
        {resetRequests.length} Pending
      </span>

      <button
        type="button"
        onClick={fetchPasswordResetRequests}
        disabled={requestsLoading}
        className="p-2 rounded-lg border border-gray-200 hover:bg-gray-50 disabled:opacity-50"
        title="Refresh requests"
      >
        <FaRedo className={requestsLoading ? "animate-spin" : ""} />
      </button>
    </div>
  </div>

  {requestsLoading && resetRequests.length === 0 ? (
    <div className="text-center py-8 text-gray-500">
      Loading requests...
    </div>
  ) : resetRequests.length === 0 ? (
    <div className="text-center py-8 bg-gray-50 rounded-xl">
      <FaKey className="mx-auto text-2xl text-gray-400 mb-2" />
      <p className="font-medium text-gray-700">
        No pending password reset requests
      </p>
      <p className="text-sm text-gray-500 mt-1">
        New requests from owners and staff will appear here.
      </p>
    </div>
  ) : (
    <div className="space-y-3">
      {resetRequests.map((request) => {
        const user = request.user;
        const isProcessing =
          requestActionLoading === request._id;

        if (!user) return null;

        return (
          <div
            key={request._id}
            className="border border-gray-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
          >
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-semibold text-gray-900">
                  {user.name}
                </h3>

                <span className="px-2 py-1 rounded-md bg-blue-50 text-blue-700 text-xs font-semibold uppercase">
                  {user.role}
                </span>
              </div>

              <p className="text-sm text-gray-600 mt-1 break-all">
                {user.email}
              </p>

              {user.hotelId?.name && (
                <p className="text-sm text-gray-500 mt-1">
                  Hotel: {user.hotelId.name}
                </p>
              )}

              <p className="text-xs text-gray-400 mt-2">
                Requested:{" "}
                {new Date(request.createdAt).toLocaleString()}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => approvePasswordReset(request)}
                disabled={isProcessing}
                className="flex items-center gap-2 px-4 py-2 rounded-lg bg-green-600 text-white text-sm font-semibold hover:bg-green-700 disabled:opacity-50"
              >
                <FaCheck />
                Approve
              </button>

              <button
                type="button"
                onClick={() =>
                  rejectPasswordReset(request._id)
                }
                disabled={isProcessing}
                className="flex items-center gap-2 px-4 py-2 rounded-lg bg-red-50 text-red-700 text-sm font-semibold hover:bg-red-100 disabled:opacity-50"
              >
                <FaTimes />
                Reject
              </button>
            </div>
          </div>
        );
      })}
    </div>
  )}
</div>



        {/* HOTEL LIST */}

        <section
          className="rounded-panel border border-hairline bg-white p-4 shadow-card md:p-6"
          aria-label="Hotels"
        >

          <div className="mb-5 flex flex-col gap-2 md:flex-row md:items-center md:justify-between">

            <div>
              <h2 className="text-xl font-extrabold">
                Hotels
              </h2>

              <p className="mt-0.5 text-sm text-ink-secondary">
                Manage hotel accounts, subscriptions and access
              </p>
            </div>

            <p className="text-sm font-semibold text-ink-secondary">
              {totalHotels}{" "}
              {totalHotels === 1
                ? "hotel"
                : "hotels"}
            </p>

          </div>

          {loading ? (
            <div className="py-16 text-center">
              <FaSyncAlt
                className="mx-auto mb-3 animate-spin text-3xl text-brand"
                aria-hidden="true"
              />

              <p className="text-sm font-semibold text-ink-secondary">
                Loading hotels…
              </p>
            </div>
          ) : hotels.length ===
            0 ? (
            <div className="py-16 text-center">

              <FaHotel
                className="mx-auto mb-4 text-4xl text-ink-disabled"
                aria-hidden="true"
              />

              <h3 className="text-lg font-extrabold text-ink">
                No hotels yet
              </h3>

              <p className="mt-1.5 text-sm text-ink-secondary">
                Create a hotel to get started.
              </p>

              <button
                type="button"
                onClick={() =>
                  setShowModal(
                    true
                  )
                }
                className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-card bg-brand px-5 text-sm font-bold text-white transition hover:bg-brand-strong"
              >
                <FaPlus aria-hidden="true" />

                Create Hotel
              </button>
            </div>
          ) : (
            <div className="space-y-3.5">

              {hotels.map(
                (hotel) => {
                  const isActive =
                    hotel.isActive !==
                    false;

                  const owner =
                    hotel.owner;

                  const isLoading =
                    actionLoading ===
                    hotel._id;

                  const subscription =
                    getSubscriptionInfo(
                      owner
                    );

                  return (
                    <article
                      key={
                        hotel._id
                      }
                      className={`rounded-card border p-4 md:p-5 ${
                        isActive
                          ? "border-hairline bg-white"
                          : "border-status-delayed-line/40 bg-status-delayed-surface/40"
                      }`}
                    >

                      <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">

                        <div className="flex-1">

                          <div className="flex items-start gap-3">

                            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-card bg-brand-light text-brand">
                              <FaHotel aria-hidden="true" />
                            </span>

                            <div className="min-w-0">

                              <h3 className="break-words text-lg font-extrabold text-ink md:text-xl">
                                {hotel.name ||
                                  "Unnamed Hotel"}
                              </h3>

                              <p className="mt-0.5 break-all text-xs text-ink-disabled">
                                ID:{" "}
                                {hotel._id}
                              </p>

                            </div>

                          </div>

                          <div className="mt-4 grid grid-cols-1 gap-2.5 md:grid-cols-2">

                            <p className="flex items-start gap-2 text-sm text-ink-secondary">
                              <FaMapMarkerAlt
                                className="mt-0.5 shrink-0 text-ink-disabled"
                                aria-hidden="true"
                              />

                              <span>
                                {hotel.address ||
                                  "No address"}
                              </span>
                            </p>

                            <p className="flex items-center gap-2 text-sm text-ink-secondary">
                              <FaPhone
                                className="shrink-0 text-ink-disabled"
                                aria-hidden="true"
                              />

                              <span>
                                {hotel.phone ||
                                  "No phone"}
                              </span>
                            </p>

                          </div>

                          {/* SUBSCRIPTION */}

                          <div className="mt-4 rounded-card border border-hairline bg-canvas p-4">

                            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">

                              <div>
                                <p className="text-xs font-bold uppercase tracking-wider text-ink-disabled">
                                  Subscription
                                </p>

                                <p className="mt-1 text-lg font-extrabold capitalize text-ink">
                                  {getPlanLabel(
                                    subscription.plan
                                  )}
                                </p>
                              </div>

                              <span
                                className={`w-fit rounded-full px-3 py-1.5 text-xs font-extrabold ${
                                  subscription.status ===
                                  "active"
                                    ? "bg-status-ready-surface text-status-ready-ink"
                                    : subscription.status ===
                                      "expiring"
                                      ? "bg-status-delayed-surface text-status-delayed-ink"
                                      : subscription.status ===
                                        "expired"
                                        ? "bg-status-delayed-surface text-status-delayed-ink"
                                        : "bg-subtle text-ink-secondary"
                                }`}
                              >
                                {subscription.status ===
                                "active"
                                  ? "Active"
                                  : subscription.status ===
                                    "expiring"
                                    ? "Expiring Soon"
                                    : subscription.status ===
                                      "expired"
                                      ? "Expired"
                                      : "Date Not Set"}
                              </span>

                            </div>

                            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">

                              <div>
                                <p className="flex items-center gap-1.5 text-xs font-bold text-ink-disabled">
                                  <FaCalendarAlt aria-hidden="true" />
                                  Started
                                </p>

                                <p className="mt-1 text-sm font-bold text-ink">
                                  {formatSubscriptionDate(
                                    subscription.startedAt
                                  )}
                                </p>
                              </div>

                              <div>
                                <p className="flex items-center gap-1.5 text-xs font-bold text-ink-disabled">
                                  <FaCalendarAlt aria-hidden="true" />
                                  Expires
                                </p>

                                <p className="mt-1 text-sm font-bold text-ink">
                                  {formatSubscriptionDate(
                                    subscription.expiresAt
                                  )}
                                </p>
                              </div>

                              <div>
                                <p className="flex items-center gap-1.5 text-xs font-bold text-ink-disabled">
                                  <FaClock aria-hidden="true" />
                                  Remaining
                                </p>

                                <p
                                  className={`mt-1 text-sm font-extrabold ${
                                    subscription.status ===
                                    "expired"
                                      ? "text-status-delayed-ink"
                                      : subscription.status ===
                                        "expiring"
                                        ? "text-status-delayed-ink"
                                        : "text-ink"
                                  }`}
                                >
                                  {subscription.daysRemaining ===
                                  null
                                    ? "Not available"
                                    : subscription.daysRemaining <=
                                      0
                                      ? "Expired"
                                      : `${subscription.daysRemaining} ${
                                          subscription.daysRemaining ===
                                          1
                                            ? "day"
                                            : "days"
                                        }`}
                                </p>
                              </div>

                            </div>

                          </div>

                          {/* OWNER */}

                          {owner ? (
                            <div className="mt-4 rounded-card border border-hairline bg-canvas p-3.5">

                              <div className="mb-2.5 flex items-center justify-between gap-3">

                                <p className="text-xs font-bold uppercase tracking-wider text-ink-disabled">
                                  Owner
                                </p>

                                <button
                                  type="button"
                                  disabled={
                                    actionLoading ===
                                    `password-${owner._id}`
                                  }
                                  onClick={() =>
                                    resetPassword(
                                      owner
                                    )
                                  }
                                  className="flex min-h-9 items-center gap-2 rounded-card border border-hairline bg-white px-3 text-xs font-bold text-ink transition hover:bg-subtle disabled:opacity-50"
                                >
                                  <FaKey aria-hidden="true" />

                                  {actionLoading ===
                                  `password-${owner._id}`
                                    ? "Resetting…"
                                    : "Reset Password"}
                                </button>

                              </div>

                              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">

                                <p className="flex min-w-0 items-center gap-2 text-sm font-semibold text-ink">

                                  <FaUser
                                    className="shrink-0 text-brand"
                                    aria-hidden="true"
                                  />

                                  <span className="truncate">
                                    {owner.name ||
                                      "No name"}
                                  </span>

                                </p>

                                <p className="flex min-w-0 items-center gap-2 text-sm font-semibold text-ink">

                                  <FaEnvelope
                                    className="shrink-0 text-brand"
                                    aria-hidden="true"
                                  />

                                  <span className="break-all">
                                    {owner.email ||
                                      "No email"}
                                  </span>

                                </p>

                              </div>

                            </div>
                          ) : (
                            <div className="mt-4 rounded-card border border-status-new-line/40 bg-status-new-surface p-3.5">
                              <p className="text-sm font-semibold text-status-new-ink">
                                No owner is linked to this hotel.
                              </p>
                            </div>
                          )}

                        </div>

                        {/* STATUS */}

                        <div className="flex flex-col items-start gap-2 xl:items-end">

                          <span
                            className={`rounded-full px-3.5 py-1.5 text-xs font-extrabold ${
                              isActive
                                ? "bg-status-ready-surface text-status-ready-ink"
                                : "bg-status-delayed-surface text-status-delayed-ink"
                            }`}
                          >
                            {isActive
                              ? "Active"
                              : "Inactive"}
                          </span>

                          {hotel.setupCompleted !==
                            undefined && (
                            <span
                              className={`rounded-full px-3 py-1 text-xs font-bold ${
                                hotel.setupCompleted
                                  ? "bg-status-preparing-surface text-status-preparing-ink"
                                  : "bg-status-new-surface text-status-new-ink"
                              }`}
                            >
                              {hotel.setupCompleted
                                ? "Setup complete"
                                : "Setup pending"}
                            </span>
                          )}

                        </div>

                      </div>

                      {/* ACTIONS */}

                      <div className="mt-4 flex flex-wrap gap-2.5 border-t border-hairline pt-4">

                        {isActive ? (
                          <button
                            type="button"
                            disabled={
                              isLoading
                            }
                            onClick={() =>
                              deactivateHotel(
                                hotel._id
                              )
                            }
                            className="flex min-h-10 items-center gap-2 rounded-card border border-status-new-line/40 bg-status-new-surface px-4 text-sm font-bold text-status-new-ink transition hover:brightness-95 disabled:opacity-50"
                          >
                            <FaPowerOff aria-hidden="true" />

                            {isLoading
                              ? "Please wait…"
                              : "Deactivate"}
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={
                              isLoading
                            }
                            onClick={() =>
                              activateHotel(
                                hotel._id
                              )
                            }
                            className="flex min-h-10 items-center gap-2 rounded-card border border-status-ready-line/40 bg-status-ready-surface px-4 text-sm font-bold text-status-ready-ink transition hover:brightness-95 disabled:opacity-50"
                          >
                            <FaPowerOff aria-hidden="true" />

                            {isLoading
                              ? "Please wait…"
                              : "Activate"}
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={
                            isLoading
                          }
                          onClick={() =>
                            openStaffModal(
                              hotel
                            )
                          }
                          className="flex min-h-10 items-center gap-2 rounded-card border border-hairline bg-white px-4 text-sm font-bold text-ink transition hover:bg-subtle disabled:opacity-50"
                        >
                          <FaUsers aria-hidden="true" />

                          Staff
                        </button>

                        <button
                          type="button"
                          disabled={
                            isLoading
                          }
                          onClick={() =>
                            openExtendModal(
                              hotel
                            )
                          }
                          className="flex min-h-10 items-center gap-2 rounded-card border border-hairline bg-white px-4 text-sm font-bold text-ink transition hover:bg-subtle disabled:opacity-50"
                        >
                          <FaRedo aria-hidden="true" />

                          Extend Plan
                        </button>

                        <button
                          type="button"
                          disabled={
                            isLoading
                          }
                          onClick={() =>
                            deleteHotel(
                              hotel._id
                            )
                          }
                          className="flex min-h-10 items-center gap-2 rounded-card border border-status-delayed-line/40 bg-white px-4 text-sm font-bold text-status-delayed-ink transition hover:bg-status-delayed-surface disabled:opacity-50"
                        >
                          <FaTrash aria-hidden="true" />

                          {isLoading
                            ? "Please wait…"
                            : "Delete"}
                        </button>

                      </div>

                    </article>
                  );
                }
              )}

            </div>
          )}

        </section>

        {/* =====================================================
            CREATE HOTEL MODAL
        ===================================================== */}

        {showModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-ink/50 p-4">

            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="create-hotel-title"
              className="my-8 w-full max-w-xl rounded-panel border border-hairline bg-white p-6 shadow-pop"
            >

              <div className="mb-5 flex items-start justify-between gap-4">

                <div>
                  <h2
                    id="create-hotel-title"
                    className="text-xl font-extrabold md:text-2xl"
                  >
                    Create Hotel
                  </h2>

                  <p className="mt-1 text-sm text-ink-secondary">
                    Creates a hotel, owner login and subscription.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={
                    closeModal
                  }
                  disabled={
                    actionLoading ===
                    "create"
                  }
                  aria-label="Close dialog"
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-card text-ink-secondary transition hover:bg-subtle hover:text-ink disabled:opacity-50"
                >
                  <FaTimes aria-hidden="true" />
                </button>

              </div>

              {modalError && (
                <p
                  role="alert"
                  className="mb-4 rounded-card border border-status-delayed-line/40 bg-status-delayed-surface px-3.5 py-2.5 text-sm font-semibold text-status-delayed-ink"
                >
                  {modalError}
                </p>
              )}

              <label
                htmlFor="hotelName"
                className={labelClass}
              >
                Hotel Name *
              </label>

              <input
                id="hotelName"
                type="text"
                name="hotelName"
                placeholder="Hotel Name"
                value={
                  formData.hotelName
                }
                onChange={
                  handleFormChange
                }
                disabled={
                  actionLoading ===
                  "create"
                }
                className={`${inputClass} mb-4`}
              />

              <label
                htmlFor="hotelAddress"
                className={labelClass}
              >
                Hotel Address
              </label>

              <input
                id="hotelAddress"
                type="text"
                name="address"
                placeholder="Hotel address"
                value={
                  formData.address
                }
                onChange={
                  handleFormChange
                }
                disabled={
                  actionLoading ===
                  "create"
                }
                className={`${inputClass} mb-4`}
              />

              <label
                htmlFor="hotelPhone"
                className={labelClass}
              >
                Hotel Phone
              </label>

              <input
                id="hotelPhone"
                type="text"
                name="phone"
                placeholder="Hotel phone"
                value={
                  formData.phone
                }
                onChange={
                  handleFormChange
                }
                disabled={
                  actionLoading ===
                  "create"
                }
                className={`${inputClass} mb-4`}
              />

              {/* PLAN */}

              <label
                htmlFor="subscriptionPlan"
                className={labelClass}
              >
                Subscription Plan
              </label>

              <select
                id="subscriptionPlan"
                name="subscriptionPlan"
                value={
                  formData.subscriptionPlan
                }
                onChange={
                  handleFormChange
                }
                disabled={
                  actionLoading ===
                  "create"
                }
                className={`${inputClass} mb-4`}
              >
                <option value="trial">
                  Trial — 14 days
                </option>

                <option value="basic">
                  Basic — 30 days
                </option>

                <option value="premium">
                  Premium — 30 days
                </option>
              </select>

              <label
                htmlFor="ownerName"
                className={labelClass}
              >
                Owner Name *
              </label>

              <input
                id="ownerName"
                type="text"
                name="ownerName"
                placeholder="Owner name"
                value={
                  formData.ownerName
                }
                onChange={
                  handleFormChange
                }
                disabled={
                  actionLoading ===
                  "create"
                }
                className={`${inputClass} mb-4`}
              />

              <label
                htmlFor="ownerEmail"
                className={labelClass}
              >
                Owner Email *
              </label>

              <input
                id="ownerEmail"
                type="email"
                name="ownerEmail"
                placeholder="owner@example.com"
                value={
                  formData.ownerEmail
                }
                onChange={
                  handleFormChange
                }
                disabled={
                  actionLoading ===
                  "create"
                }
                className={`${inputClass} mb-4`}
              />

              <label
                htmlFor="ownerPassword"
                className={labelClass}
              >
                Owner Password *
              </label>

              <input
                id="ownerPassword"
                type="password"
                name="ownerPassword"
                placeholder="Minimum 6 characters"
                value={
                  formData.ownerPassword
                }
                onChange={
                  handleFormChange
                }
                disabled={
                  actionLoading ===
                  "create"
                }
                className={`${inputClass} mb-5`}
              />

              <div className="flex gap-3">

                <button
                  type="button"
                  onClick={
                    closeModal
                  }
                  disabled={
                    actionLoading ===
                    "create"
                  }
                  className="min-h-11 flex-1 rounded-card border border-hairline bg-white text-sm font-bold text-ink transition hover:bg-subtle disabled:opacity-50"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  onClick={
                    createHotel
                  }
                  disabled={
                    actionLoading ===
                    "create"
                  }
                  className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-card bg-brand text-sm font-bold text-white transition hover:bg-brand-strong disabled:opacity-50"
                >
                  {actionLoading ===
                  "create" ? (
                    <>
                      <FaSyncAlt
                        className="animate-spin"
                        aria-hidden="true"
                      />

                      Creating…
                    </>
                  ) : (
                    <>
                      <FaPlus aria-hidden="true" />

                      Create Hotel
                    </>
                  )}
                </button>

              </div>

            </div>
          </div>
        )}

        {/* =====================================================
            STAFF MODAL
        ===================================================== */}

        {showStaffModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-ink/50 p-4">

            <div
              role="dialog"
              aria-modal="true"
              className="my-8 w-full max-w-2xl rounded-panel border border-hairline bg-white p-6 shadow-pop"
            >

              <div className="mb-5 flex items-start justify-between gap-4">

                <div>
                  <h2 className="text-xl font-extrabold">
                    Staff Accounts
                  </h2>

                  <p className="mt-1 text-sm text-ink-secondary">
                    {staffHotel?.name ||
                      "Hotel"}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={
                    closeStaffModal
                  }
                  className="grid h-10 w-10 place-items-center rounded-card text-ink-secondary hover:bg-subtle"
                  aria-label="Close staff dialog"
                >
                  <FaTimes aria-hidden="true" />
                </button>

              </div>

              {staffLoading ? (
                <div className="py-12 text-center">

                  <FaSyncAlt
                    className="mx-auto mb-3 animate-spin text-2xl text-brand"
                    aria-hidden="true"
                  />

                  <p className="text-sm font-semibold text-ink-secondary">
                    Loading staff…
                  </p>

                </div>
              ) : staff.length ===
                0 ? (
                <div className="rounded-card border border-hairline bg-canvas p-8 text-center">

                  <FaUsers
                    className="mx-auto mb-3 text-3xl text-ink-disabled"
                    aria-hidden="true"
                  />

                  <p className="font-bold text-ink">
                    No staff accounts
                  </p>

                  <p className="mt-1 text-sm text-ink-secondary">
                    This hotel currently has no staff accounts.
                  </p>

                </div>
              ) : (
                <div className="space-y-3">

                  {staff.map(
                    (member) => (
                      <div
                        key={
                          member._id
                        }
                        className="rounded-card border border-hairline bg-canvas p-4"
                      >

                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">

                          <div className="min-w-0">

                            <p className="font-extrabold text-ink">
                              {member.name ||
                                "Unnamed Staff"}
                            </p>

                            <p className="mt-0.5 break-all text-sm text-ink-secondary">
                              {member.email}
                            </p>

                            <div className="mt-2 flex flex-wrap gap-2">

                              <span className="rounded-full bg-subtle px-2.5 py-1 text-xs font-bold text-ink-secondary">
                                {member.position ||
                                  "Staff"}
                              </span>

                              <span className="rounded-full bg-status-ready-surface px-2.5 py-1 text-xs font-bold text-status-ready-ink">
                                {member.accountStatus ||
                                  "active"}
                              </span>

                            </div>

                          </div>

                          <button
                            type="button"
                            disabled={
                              actionLoading ===
                              `password-${member._id}`
                            }
                            onClick={() =>
                              resetPassword(
                                member
                              )
                            }
                            className="flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-card border border-hairline bg-white px-4 text-sm font-bold text-ink hover:bg-subtle disabled:opacity-50"
                          >

                            <FaKey aria-hidden="true" />

                            {actionLoading ===
                            `password-${member._id}`
                              ? "Resetting…"
                              : "Reset Password"}

                          </button>

                        </div>

                      </div>
                    )
                  )}

                </div>
              )}

            </div>
          </div>
        )}

        {/* =====================================================
            PASSWORD RESULT MODAL
        ===================================================== */}

        {showPasswordModal &&
          passwordResetData && (
            <div className="fixed inset-0 z-[60] flex items-center justify-center bg-ink/50 p-4">

              <div
                role="dialog"
                aria-modal="true"
                className="w-full max-w-md rounded-panel border border-hairline bg-white p-6 shadow-pop"
              >

                <div className="flex items-start justify-between gap-4">

                  <div>
                    <h2 className="text-xl font-extrabold">
                      Password Reset
                    </h2>

                    <p className="mt-1 text-sm text-ink-secondary">
                      Temporary password generated successfully.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setShowPasswordModal(
                        false
                      );
                      setPasswordResetData(
                        null
                      );
                    }}
                    className="grid h-10 w-10 place-items-center rounded-card text-ink-secondary hover:bg-subtle"
                    aria-label="Close password dialog"
                  >
                    <FaTimes aria-hidden="true" />
                  </button>

                </div>

                <div className="mt-5 rounded-card border border-status-new-line/40 bg-status-new-surface p-4">

                  <p className="text-xs font-bold uppercase tracking-wider text-status-new-ink">
                    {passwordResetData.role}
                  </p>

                  <p className="mt-1 font-extrabold text-status-new-ink">
                    {passwordResetData.name}
                  </p>

                  <p className="mt-0.5 break-all text-sm text-status-new-ink/80">
                    {passwordResetData.email}
                  </p>

                </div>

                <div className="mt-4">

                  <p className="mb-2 text-sm font-bold text-ink">
                    Temporary Password
                  </p>

                  <div className="flex gap-2">

                    <input
                      readOnly
                      value={
                        passwordResetData.temporaryPassword
                      }
                      className={`${inputClass} font-mono font-bold`}
                      onFocus={(e) =>
                        e.target.select()
                      }
                    />

                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(
                            passwordResetData.temporaryPassword
                          );

                          setNotice({
                            type: "success",
                            text:
                              "Temporary password copied.",
                          });
                        } catch {
                          setNotice({
                            type: "error",
                            text:
                              "Could not copy password.",
                          });
                        }
                      }}
                      className="shrink-0 rounded-card bg-brand px-4 text-sm font-bold text-white hover:bg-brand-strong"
                    >
                      Copy
                    </button>

                  </div>

                </div>

                <p className="mt-4 text-xs leading-5 text-ink-secondary">
                  This temporary password is shown only after this reset. The user will be required to change it after logging in.
                </p>

                <button
                  type="button"
                  onClick={() => {
                    setShowPasswordModal(
                      false
                    );
                    setPasswordResetData(
                      null
                    );
                  }}
                  className="mt-5 min-h-11 w-full rounded-card bg-brand text-sm font-bold text-white hover:bg-brand-strong"
                >
                  Done
                </button>

              </div>

            </div>
          )}

        {/* =====================================================
            EXTEND PLAN MODAL
        ===================================================== */}

        {showExtendModal &&
          extendHotel && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4">

              <div
                role="dialog"
                aria-modal="true"
                className="w-full max-w-md rounded-panel border border-hairline bg-white p-6 shadow-pop"
              >

                <div className="flex items-start justify-between gap-4">

                  <div>
                    <h2 className="text-xl font-extrabold">
                      Extend Subscription
                    </h2>

                    <p className="mt-1 text-sm text-ink-secondary">
                      {extendHotel.name}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={
                      closeExtendModal
                    }
                    disabled={
                      actionLoading ===
                      "extend"
                    }
                    className="grid h-10 w-10 place-items-center rounded-card text-ink-secondary hover:bg-subtle disabled:opacity-50"
                    aria-label="Close subscription dialog"
                  >
                    <FaTimes aria-hidden="true" />
                  </button>

                </div>

                <div className="mt-5 rounded-card border border-hairline bg-canvas p-4">

                  <p className="text-xs font-bold uppercase tracking-wider text-ink-disabled">
                    Current Plan
                  </p>

                  <p className="mt-1 text-lg font-extrabold capitalize text-ink">
                    {getPlanLabel(
                      extendHotel
                        .owner
                        ?.subscriptionPlan ||
                        "trial"
                    )}
                  </p>

                  <p className="mt-3 text-xs font-bold uppercase tracking-wider text-ink-disabled">
                    Current Expiry
                  </p>

                  <p className="mt-1 text-sm font-bold text-ink">
                    {formatSubscriptionDate(
                      extendHotel
                        .owner
                        ?.subscriptionExpiresAt
                        ? new Date(
                            extendHotel
                              .owner
                              .subscriptionExpiresAt
                          )
                        : null
                    )}
                  </p>

                </div>

                <label
                  htmlFor="extendPlan"
                  className="mt-5 block"
                >
                  <span className={labelClass}>
                    Plan
                  </span>

                  <select
                    id="extendPlan"
                    value={
                      extendPlan
                    }
                    onChange={(e) =>
                      setExtendPlan(
                        e.target.value
                      )
                    }
                    disabled={
                      actionLoading ===
                      "extend"
                    }
                    className={inputClass}
                  >
                    <option value="">
                      Keep current plan
                    </option>

                    <option value="trial">
                      Trial
                    </option>

                    <option value="basic">
                      Basic
                    </option>

                    <option value="premium">
                      Premium
                    </option>
                  </select>
                </label>

                <label
                  htmlFor="extendDays"
                  className="mt-4 block"
                >
                  <span className={labelClass}>
                    Extend By
                  </span>

                  <select
                    id="extendDays"
                    value={
                      extendDays
                    }
                    onChange={(e) =>
                      setExtendDays(
                        e.target.value
                      )
                    }
                    disabled={
                      actionLoading ===
                      "extend"
                    }
                    className={inputClass}
                  >
                    <option value="7">
                      7 days
                    </option>

                    <option value="14">
                      14 days
                    </option>

                    <option value="30">
                      30 days
                    </option>

                    <option value="60">
                      60 days
                    </option>

                    <option value="90">
                      90 days
                    </option>

                    <option value="180">
                      180 days
                    </option>

                    <option value="365">
                      1 year
                    </option>
                  </select>
                </label>

                <div className="mt-5 flex gap-3">

                  <button
                    type="button"
                    onClick={
                      closeExtendModal
                    }
                    disabled={
                      actionLoading ===
                      "extend"
                    }
                    className="min-h-11 flex-1 rounded-card border border-hairline bg-white text-sm font-bold text-ink hover:bg-subtle disabled:opacity-50"
                  >
                    Cancel
                  </button>

                  <button
                    type="button"
                    onClick={
                      extendSubscription
                    }
                    disabled={
                      actionLoading ===
                      "extend"
                    }
                    className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-card bg-brand text-sm font-bold text-white hover:bg-brand-strong disabled:opacity-50"
                  >
                    {actionLoading ===
                    "extend" ? (
                      <>
                        <FaSyncAlt
                          className="animate-spin"
                          aria-hidden="true"
                        />

                        Updating…
                      </>
                    ) : (
                      <>
                        <FaRedo aria-hidden="true" />

                        Extend
                      </>
                    )}
                  </button>

                </div>

              </div>
            </div>
          )}

      </div>
    </div>
  );
}