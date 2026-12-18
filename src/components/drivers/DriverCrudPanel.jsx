"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BusFront,
  CheckCircle2,
  CircleAlert,
  CircleCheck,
  IdCard,
  Pencil,
  Phone,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  TriangleAlert,
  Upload,
  UserCheck,
  UserMinus,
  UserPlus,
  X,
} from "lucide-react";
import AppShell from "@/components/ui/AppShell";
import Avatar from "@/components/ui/Avatar";
import Modal from "@/components/ui/Modal";
import { useAuth } from "@/components/providers/AuthProvider";
import {
  assignDriverToBus,
  createDriver,
  deleteDriver,
  fetchBusForAccount,
  fetchBuses,
  fetchDrivers,
  setDriverBusAssignment,
  updateDriver,
  uploadDriverPhoto,
} from "@/lib/dataService";
import { prettyPhone, telHref } from "@/lib/format";
import styles from "./DriverCrudPanel.module.css";

const FILTERS = [
  { id: "all", label: "All" },
  { id: "active", label: "Active" },
  { id: "inactive", label: "Inactive" },
  { id: "unassigned", label: "No bus" },
];

const EMPTY_LIST = [];

function driverBuses(driver) {
  return Array.isArray(driver?.buses) ? driver.buses : EMPTY_LIST;
}

function phoneDigits(phone) {
  return String(phone || "").replace(/\D/g, "");
}

function busNumbers(list) {
  return list.map((bus) => bus.bus_number).join(", ");
}

function isAllowedPhotoValue(value) {
  const text = String(value || "").trim();
  if (!text) return true;
  return (
    /^https?:\/\//i.test(text) ||
    /^data:image\/(png|jpe?g|webp|gif);base64,/i.test(text)
  );
}

function matchesQuery(driver, rawQuery) {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return true;
  if (String(driver.full_name || "").toLowerCase().includes(query)) return true;
  if (String(driver.license_number || "").toLowerCase().includes(query)) return true;

  const digits = query.replace(/\D/g, "");
  if (digits.length >= 3 && phoneDigits(driver.phone).includes(digits)) return true;

  return driverBuses(driver).some((bus) =>
    `${bus.bus_number || ""} ${bus.route_label || ""}`.toLowerCase().includes(query)
  );
}

function sortDrivers(list, role, ownDriverId) {
  return [...list].sort((a, b) => {
    if (role === "bus") {
      const aOwn = ownDriverId && a.id === ownDriverId ? 0 : 1;
      const bOwn = ownDriverId && b.id === ownDriverId ? 0 : 1;
      if (aOwn !== bOwn) return aOwn - bOwn;
    }
    if (a.is_active !== b.is_active) return a.is_active ? -1 : 1;
    return String(a.full_name || "").localeCompare(String(b.full_name || ""));
  });
}

function assignmentChanged(currentBuses, targetBusId) {
  const currentIds = currentBuses.map((bus) => bus.id).sort();
  const targetIds = targetBusId ? [targetBusId] : [];
  return (
    currentIds.length !== targetIds.length ||
    currentIds.some((id, index) => id !== targetIds[index])
  );
}

function emptyDirectoryCopy({ driverCount, counts, filter, query }) {
  if (!driverCount) {
    return {
      illustration: "/illustrations/no-data.svg",
      title: "No drivers on record yet",
      body: "Add the first driver, then fix them to a bus so students see the right contact.",
      action: "add",
    };
  }
  if (query.trim()) {
    return {
      illustration: "/illustrations/search.svg",
      title: "No drivers match your search",
      body: "Try a different name, phone number, licence number or bus number.",
      action: "clear",
    };
  }
  if (filter === "inactive" && !counts.inactive) {
    return {
      illustration: "/illustrations/no-data.svg",
      title: "No inactive drivers",
      body: "Every driver on record is currently marked active.",
      action: "clear",
    };
  }
  if (filter === "unassigned" && !counts.unassigned) {
    return {
      illustration: "/illustrations/no-data.svg",
      title: "Every driver has a bus",
      body: "All drivers on record are fixed to a bus right now.",
      action: "clear",
    };
  }
  return {
    illustration: "/illustrations/search.svg",
    title: "No drivers in this view",
    body: "Switch back to All to see every driver on record.",
    action: "clear",
  };
}

function StatusBadge({ active }) {
  return active ? (
    <span className="badge badge-green">Active</span>
  ) : (
    <span className="badge badge-neutral">Inactive</span>
  );
}

function Kpi({ tone = "", icon, value, label, sub }) {
  return (
    <div className={`${styles.kpi} ${tone ? styles[tone] : ""}`}>
      <span className={styles.kpiIcon} aria-hidden="true">
        {icon}
      </span>
      <div className={styles.kpiText}>
        <div className={styles.kpiValue}>{value}</div>
        <div className={styles.kpiLabel}>{label}</div>
        <div className={styles.kpiSub}>{sub}</div>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────
   Driver form (add / edit)
   ───────────────────────────────────────────────────────────── */

function DriverFormModal({
  mode,
  driver,
  buses,
  role,
  ownBusId,
  presetBusId,
  onClose,
  onSaved,
}) {
  const editing = mode === "edit" && Boolean(driver);
  const assignedBuses = driverBuses(driver);
  const ownBus = buses.find((bus) => bus.id === ownBusId) || null;
  const lockedToOtherBus =
    role === "bus" && assignedBuses.some((bus) => bus.id !== ownBusId);
  const assignmentLocked =
    lockedToOtherBus || (role === "bus" && !ownBus);
  const initialBusId = editing
    ? assignedBuses[0]?.id || ""
    : presetBusId || (role === "bus" ? ownBusId || "" : "");

  const [fullName, setFullName] = useState(driver?.full_name || "");
  const [phone, setPhone] = useState(driver?.phone || "");
  const [license, setLicense] = useState(driver?.license_number || "");
  const [photoUrl, setPhotoUrl] = useState(driver?.photo_url || "");
  const [isActive, setIsActive] = useState(driver ? driver.is_active !== false : true);
  const [busId, setBusId] = useState(initialBusId);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState(null);
  const fileRef = useRef(null);

  const busOptions = role === "bus" ? (ownBus ? [ownBus] : []) : buses;
  const selectedBus = buses.find((bus) => bus.id === busId) || null;
  const selectedBusDriver = selectedBus?.driver || null;
  const otherAssignedBuses = assignedBuses.filter((bus) => bus.id !== busId);

  let busHint = "";
  if (assignmentLocked) {
    busHint = lockedToOtherBus
      ? `This driver is fixed to ${busNumbers(assignedBuses)}. Only the transport office can move them to another bus.`
      : "No bus is linked to this account, so the bus assignment stays unchanged.";
  } else if (!busId) {
    busHint =
      editing && assignedBuses.length
        ? `Saving removes this driver from ${busNumbers(
            assignedBuses
          )}. That bus will show "No driver assigned" until someone new is fixed.`
        : "The driver stays available for any bus.";
  } else {
    const alreadyThere =
      assignedBuses.length === 1 && assignedBuses[0].id === busId;
    if (alreadyThere) {
      busHint = `Already fixed to ${selectedBus?.bus_number || "this bus"}.`;
    } else {
      const bits = [];
      if (otherAssignedBuses.length) {
        bits.push(`Moves from ${busNumbers(otherAssignedBuses)}.`);
      }
      if (selectedBusDriver && selectedBusDriver.id !== driver?.id) {
        bits.push(
          `Replaces ${selectedBusDriver.full_name || "the current driver"} on ${
            selectedBus?.bus_number || "this bus"
          }.`
        );
      }
      bits.push(`This becomes the fixed driver on ${selectedBus?.bus_number || "the selected bus"}.`);
      busHint = bits.join(" ");
    }
  }

  const handlePhotoFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || busy) return;
    setUploading(true);
    setUploadError(null);
    try {
      const url = await uploadDriverPhoto(file);
      setPhotoUrl(url);
      setErrors((prev) => ({ ...prev, photoUrl: undefined }));
    } catch (err) {
      setUploadError(err?.message || "Could not upload that photo. Try a smaller image or paste a URL.");
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (busy || uploading) return;

    const nextErrors = {};
    const name = fullName.trim();
    const phoneValue = phone.trim();
    const licenseValue = license.trim();
    const photoValue = photoUrl.trim();
    const digits = phoneDigits(phoneValue);

    if (name.length < 2) nextErrors.fullName = "Enter the driver's full name.";
    else if (name.length > 80) nextErrors.fullName = "Keep the name under 80 characters.";

    if (!digits) nextErrors.phone = "Enter a phone number for the Call buttons.";
    else if (digits.length < 10 || digits.length > 15) {
      nextErrors.phone = "Enter a valid phone number with 10 to 15 digits.";
    }

    if (licenseValue.length > 40) {
      nextErrors.license = "Keep the licence number under 40 characters.";
    }
    if (!isAllowedPhotoValue(photoValue)) {
      nextErrors.photoUrl = "Enter an http(s) image link or upload a photo file.";
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) {
      setFormError("Please fix the highlighted fields and try again.");
      return;
    }

    setBusy(true);
    setFormError(null);

    const payload = {
      full_name: name,
      phone: phoneValue,
      license_number: licenseValue || null,
      photo_url: photoValue || null,
      is_active: isActive,
    };
    const targetBusId = assignmentLocked ? undefined : busId || null;

    try {
      if (!editing) {
        const created = await createDriver(payload, null);
        if (targetBusId) {
          try {
            await setDriverBusAssignment(created.id, targetBusId, buses);
          } catch (assignErr) {
            onSaved({
              tone: "warning",
              text: `${name} was added, but the bus assignment didn't finish. ${
                assignErr?.message || "Assign them again from the bus roster."
              }`,
            });
            return;
          }
        }
        onSaved({
          tone: "success",
          text: targetBusId
            ? `${name} was added and fixed to ${
                buses.find((bus) => bus.id === targetBusId)?.bus_number || "the selected bus"
              }.`
            : `${name} was added to the driver directory.`,
        });
        return;
      }

      await updateDriver(driver.id, payload, undefined);

      if (targetBusId !== undefined && assignmentChanged(assignedBuses, targetBusId)) {
        try {
          await setDriverBusAssignment(driver.id, targetBusId, buses);
        } catch (assignErr) {
          onSaved({
            tone: "warning",
            text: `${name}'s details were saved, but the bus assignment didn't finish. ${
              assignErr?.message || "Check the bus roster and try the assignment again."
            }`,
          });
          return;
        }
      }

      onSaved({ tone: "success", text: `${name}'s details were saved.` });
    } catch (err) {
      setFormError(err?.message || "Could not save this driver. Please try again.");
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={editing ? "Edit driver" : "Add a driver"}
      eyebrow="Driver details"
      subtitle={
        editing
          ? "Update the contact details or change which bus this driver is fixed to."
          : "Add the driver once, then fix them to a bus so students and maps show the right contact."
      }
      size="lg"
      busy={busy}
      initialFocusSelector="#driver-name"
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button
            type="submit"
            form="driver-form"
            className="btn btn-primary"
            disabled={busy || uploading}
          >
            {busy ? (
              <>
                <span className="spinner" style={{ width: 16, height: 16 }} aria-hidden="true" />
                Saving…
              </>
            ) : editing ? (
              "Save changes"
            ) : (
              "Add driver"
            )}
          </button>
        </>
      }
    >
      <form id="driver-form" className={styles.form} onSubmit={handleSubmit} noValidate>
        {formError ? (
          <div className="alert alert-error" role="alert">
            <CircleAlert size={17} aria-hidden="true" />
            <span>{formError}</span>
          </div>
        ) : null}

        <div className={styles.formGrid}>
          <div className="field">
            <label className="label" htmlFor="driver-name">
              Full name
              <span className={styles.req}>Required</span>
            </label>
            <input
              id="driver-name"
              className="input"
              type="text"
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              placeholder="e.g. Surya Prakash Reddy"
              autoComplete="name"
              aria-required="true"
              aria-invalid={errors.fullName ? "true" : undefined}
              aria-describedby={errors.fullName ? "driver-name-error" : undefined}
              disabled={busy}
            />
            {errors.fullName ? (
              <p className="error-text" id="driver-name-error">
                <CircleAlert size={14} aria-hidden="true" />
                {errors.fullName}
              </p>
            ) : null}
          </div>

          <div className="field">
            <label className="label" htmlFor="driver-phone">
              Phone number
              <span className={styles.req}>Required</span>
            </label>
            <input
              id="driver-phone"
              className="input"
              type="tel"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              placeholder="+91 98480 20004"
              autoComplete="tel"
              inputMode="tel"
              aria-required="true"
              aria-invalid={errors.phone ? "true" : undefined}
              aria-describedby={errors.phone ? "driver-phone-error" : "driver-phone-hint"}
              disabled={busy}
            />
            {errors.phone ? (
              <p className="error-text" id="driver-phone-error">
                <CircleAlert size={14} aria-hidden="true" />
                {errors.phone}
              </p>
            ) : (
              <p className="hint" id="driver-phone-hint">
                Powers the one-tap Call buttons for students and the bus console.
              </p>
            )}
          </div>
        </div>

        <div className={styles.formGrid}>
          <div className="field">
            <label className="label" htmlFor="driver-license">
              Licence number
              <span className={styles.optional}>Optional</span>
            </label>
            <input
              id="driver-license"
              className="input"
              type="text"
              value={license}
              onChange={(event) => setLicense(event.target.value)}
              placeholder="e.g. AP31 20260012345"
              aria-invalid={errors.license ? "true" : undefined}
              aria-describedby={errors.license ? "driver-license-error" : undefined}
              disabled={busy}
            />
            {errors.license ? (
              <p className="error-text" id="driver-license-error">
                <CircleAlert size={14} aria-hidden="true" />
                {errors.license}
              </p>
            ) : null}
          </div>

          <div className="field">
            <label className="label" htmlFor="driver-bus">
              Fixed bus
              <span className={styles.optional}>Optional</span>
            </label>
            <select
              id="driver-bus"
              className="input"
              value={assignmentLocked ? assignedBuses[0]?.id || "" : busId}
              onChange={(event) => setBusId(event.target.value)}
              disabled={busy || assignmentLocked}
              aria-describedby="driver-bus-hint"
            >
              {!assignmentLocked ? (
                <option value="">No bus — available driver</option>
              ) : null}
              {assignmentLocked && assignedBuses.length ? (
                <option value={assignedBuses[0].id}>
                  {assignedBuses[0].bus_number} ·{" "}
                  {assignedBuses[0].route_label || "Currently assigned"}
                </option>
              ) : null}
              {assignmentLocked && !assignedBuses.length ? (
                <option value="">No bus assigned</option>
              ) : null}
              {!assignmentLocked
                ? busOptions.map((bus) => (
                    <option key={bus.id} value={bus.id}>
                      {bus.bus_number} · {bus.route_label || bus.route_name}
                    </option>
                  ))
                : null}
            </select>
            <p className="hint" id="driver-bus-hint">
              {busHint}
            </p>
          </div>
        </div>

        <div className={styles.photoBlock}>
          <Avatar name={fullName || "New driver"} photoUrl={photoUrl} size="lg" />
          <div className={styles.photoFields}>
            <label className="label" htmlFor="driver-photo-url">
              Driver photo
              <span className={styles.optional}>Optional</span>
            </label>
            <div className={styles.photoRow}>
              <input
                id="driver-photo-url"
                className="input"
                type="text"
                value={photoUrl}
                onChange={(event) => setPhotoUrl(event.target.value)}
                placeholder="https://example.com/photo.jpg"
                inputMode="url"
                aria-invalid={errors.photoUrl ? "true" : undefined}
                aria-describedby="driver-photo-help"
                disabled={busy}
              />
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => fileRef.current?.click()}
                disabled={busy || uploading}
              >
                {uploading ? (
                  <span className="spinner" style={{ width: 15, height: 15 }} aria-hidden="true" />
                ) : (
                  <Upload size={15} aria-hidden="true" />
                )}
                {uploading ? "Uploading…" : "Upload"}
              </button>
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              onChange={handlePhotoFile}
              hidden
            />
            <div className={styles.photoMeta}>
              <p className="hint" id="driver-photo-help">
                Paste an image link or upload a PNG, JPG or WEBP under 4 MB.
              </p>
              {photoUrl ? (
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => setPhotoUrl("")}
                  disabled={busy}
                >
                  Remove photo
                </button>
              ) : null}
            </div>
            {errors.photoUrl ? (
              <p className="error-text">
                <CircleAlert size={14} aria-hidden="true" />
                {errors.photoUrl}
              </p>
            ) : null}
            {uploadError ? (
              <p className="error-text" role="alert">
                <CircleAlert size={14} aria-hidden="true" />
                {uploadError}
              </p>
            ) : null}
          </div>
        </div>

        <label className={styles.activeRow} htmlFor="driver-active">
          <input
            id="driver-active"
            type="checkbox"
            checked={isActive}
            onChange={(event) => setIsActive(event.target.checked)}
            disabled={busy}
          />
          <span>
            <span className={styles.activeTitle}>Active driver</span>
            <span className={styles.activeHint}>
              Inactive drivers stay on record but are marked as not currently driving.
            </span>
          </span>
        </label>
      </form>
    </Modal>
  );
}

/* ─────────────────────────────────────────────────────────────
   Bus assignment (choose an existing driver)
   ───────────────────────────────────────────────────────────── */

function AssignDriverModal({
  bus,
  drivers,
  buses,
  role,
  ownBusId,
  onClose,
  onAssigned,
  onAddNew,
}) {
  const currentId = bus.driver_id || bus.driver?.id || "";
  const [chosenId, setChosenId] = useState(currentId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const eligibleDrivers = useMemo(() => {
    const list = drivers.filter((driver) => {
      if (role === "admin") return true;
      if (driver.id === currentId) return true;
      const assigned = driverBuses(driver);
      return !assigned.length || assigned.every((item) => item.id === ownBusId);
    });
    return list.sort((a, b) => {
      if (a.id === currentId) return -1;
      if (b.id === currentId) return 1;
      if (a.is_active !== b.is_active) return a.is_active ? -1 : 1;
      return String(a.full_name || "").localeCompare(String(b.full_name || ""));
    });
  }, [drivers, role, currentId, ownBusId]);

  const chosenDriver = drivers.find((driver) => driver.id === chosenId) || null;
  const chosenOtherBuses = chosenDriver
    ? driverBuses(chosenDriver).filter((item) => item.id !== bus.id)
    : [];
  const unchanged = chosenId === currentId;

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (busy || unchanged) {
      if (unchanged) onClose();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (!chosenId) {
        await assignDriverToBus(bus.id, null);
        onAssigned({
          tone: "success",
          text: `${bus.bus_number} now has no fixed driver. Assign someone again whenever you're ready.`,
        });
        return;
      }
      await setDriverBusAssignment(chosenId, bus.id, buses);
      onAssigned({
        tone: "success",
        text: `${chosenDriver?.full_name || "The driver"} is now the fixed driver on ${bus.bus_number}.`,
      });
    } catch (err) {
      setError(err?.message || "Could not update this bus assignment. Please try again.");
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={bus.driver ? `Change driver for ${bus.bus_number}` : `Assign a driver to ${bus.bus_number}`}
      eyebrow="Bus assignment"
      subtitle={`${bus.bus_number} · ${bus.route_label || bus.route_name}`}
      size="md"
      busy={busy}
      initialFocusSelector='input[name="assign-driver"]:checked'
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button
            type="submit"
            form="assign-driver-form"
            className="btn btn-primary"
            disabled={busy || unchanged}
          >
            {busy ? (
              <>
                <span className="spinner" style={{ width: 16, height: 16 }} aria-hidden="true" />
                Saving…
              </>
            ) : (
              "Save assignment"
            )}
          </button>
        </>
      }
    >
      <form id="assign-driver-form" className={styles.assignForm} onSubmit={handleSubmit}>
        {error ? (
          <div className="alert alert-error" role="alert">
            <CircleAlert size={17} aria-hidden="true" />
            <span>{error}</span>
          </div>
        ) : null}

        <div className={styles.currentBox}>
          <span className={styles.currentLabel}>Current fixed driver</span>
          {bus.driver ? (
            <span className={styles.currentDriver}>
              <Avatar name={bus.driver.full_name} photoUrl={bus.driver.photo_url} size="sm" />
              <span>
                <strong>{bus.driver.full_name}</strong>
                <span>{prettyPhone(bus.driver.phone)}</span>
              </span>
            </span>
          ) : (
            <span className={styles.currentEmpty}>No driver assigned</span>
          )}
        </div>

        <fieldset className={styles.assignList}>
          <legend className="sr-only">Choose a fixed driver</legend>

          <label
            className={`${styles.assignOption} ${chosenId === "" ? styles.assignOptionActive : ""}`}
          >
            <input
              type="radio"
              name="assign-driver"
              value=""
              checked={chosenId === ""}
              onChange={() => setChosenId("")}
              disabled={busy}
            />
            <span className={styles.assignNoneIcon} aria-hidden="true">
              <UserMinus size={18} />
            </span>
            <span className={styles.assignText}>
              <strong>No fixed driver</strong>
              <span>Leave this bus without a driver for now.</span>
            </span>
          </label>

          {eligibleDrivers.map((driver) => {
            const assigned = driverBuses(driver);
            const otherBuses = assigned.filter((item) => item.id !== bus.id);
            const isCurrent = driver.id === currentId;
            return (
              <label
                key={driver.id}
                className={`${styles.assignOption} ${
                  chosenId === driver.id ? styles.assignOptionActive : ""
                }`}
              >
                <input
                  type="radio"
                  name="assign-driver"
                  value={driver.id}
                  checked={chosenId === driver.id}
                  onChange={() => setChosenId(driver.id)}
                  disabled={busy}
                />
                <Avatar name={driver.full_name} photoUrl={driver.photo_url} size="sm" />
                <span className={styles.assignText}>
                  <strong>
                    {driver.full_name}
                    {isCurrent ? <em className={styles.currentTag}>Current</em> : null}
                    {!driver.is_active ? (
                      <em className={styles.inactiveTag}>Inactive</em>
                    ) : null}
                  </strong>
                  <span>
                    {otherBuses.length
                      ? `Currently on ${busNumbers(otherBuses)}`
                      : isCurrent
                        ? `Fixed to ${bus.bus_number}`
                        : "No bus assigned"}
                  </span>
                </span>
                {otherBuses.length ? <em className={styles.moveTag}>Will move</em> : null}
              </label>
            );
          })}
        </fieldset>

        {chosenDriver && chosenOtherBuses.length ? (
          <p className="hint">
            Saving moves {chosenDriver.full_name} from {busNumbers(chosenOtherBuses)} to{" "}
            {bus.bus_number}. The other bus will need a new driver.
          </p>
        ) : null}
        {chosenDriver && !chosenDriver.is_active ? (
          <p className="hint">
            {chosenDriver.full_name} is marked inactive. Update their status in Edit if they are
            back on duty.
          </p>
        ) : null}

        <button
          type="button"
          className={`link-btn ${styles.addNewBtn}`}
          onClick={onAddNew}
          disabled={busy}
        >
          <UserPlus size={15} aria-hidden="true" />
          Add a new driver instead
        </button>
      </form>
    </Modal>
  );
}

/* ─────────────────────────────────────────────────────────────
   Delete confirmation
   ───────────────────────────────────────────────────────────── */

function DeleteDriverModal({ driver, onClose, onDeleted }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const assigned = driverBuses(driver);

  const handleDelete = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await deleteDriver(driver.id);
      onDeleted({
        tone: "success",
        text: assigned.length
          ? `${driver.full_name} was removed and released from ${busNumbers(assigned)}.`
          : `${driver.full_name} was removed from the driver directory.`,
      });
    } catch (err) {
      setError(err?.message || "Could not remove this driver. Please try again.");
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Remove this driver?"
      eyebrow="Driver details"
      subtitle="This permanently deletes the driver profile."
      size="sm"
      busy={busy}
      initialFocusSelector='[data-autofocus="cancel"]'
      footer={
        <>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={onClose}
            disabled={busy}
            data-autofocus="cancel"
          >
            Cancel
          </button>
          <button type="button" className="btn btn-danger" onClick={handleDelete} disabled={busy}>
            {busy ? (
              <>
                <span className="spinner" style={{ width: 16, height: 16 }} aria-hidden="true" />
                Removing…
              </>
            ) : (
              <>
                <Trash2 size={15} aria-hidden="true" />
                Remove driver
              </>
            )}
          </button>
        </>
      }
    >
      <div className={styles.deleteHead}>
        <Avatar name={driver.full_name} photoUrl={driver.photo_url} size="lg" />
        <div>
          <strong>{driver.full_name}</strong>
          <span>{prettyPhone(driver.phone)}</span>
        </div>
      </div>

      {assigned.length ? (
        <div className="alert alert-warning">
          <TriangleAlert size={17} aria-hidden="true" />
          <div>
            <strong>
              {assigned.length === 1 ? "This bus" : "These buses"} will need a new driver:
            </strong>
            <span>
              {busNumbers(assigned)} will show &quot;No driver assigned&quot; until someone new is
              fixed.
            </span>
          </div>
        </div>
      ) : (
        <p className={styles.deleteBody}>
          This driver isn&apos;t fixed to a bus, so removing them won&apos;t affect any live route.
        </p>
      )}

      {error ? (
        <div className="alert alert-error" role="alert">
          <CircleAlert size={17} aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}
    </Modal>
  );
}

/* ─────────────────────────────────────────────────────────────
   Page
   ───────────────────────────────────────────────────────────── */

export default function DriverCrudPanel() {
  const { user, profile } = useAuth();
  const role = profile?.role || "admin";

  const [drivers, setDrivers] = useState([]);
  const [buses, setBuses] = useState([]);
  const [ownBusId, setOwnBusId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [notice, setNotice] = useState(null);
  const [formModal, setFormModal] = useState(null);
  const [assignBusId, setAssignBusId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const modalSeqRef = useRef(0);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [driverRows, busRows, mine] = await Promise.all([
          fetchDrivers(),
          fetchBuses(),
          user && role === "bus" ? fetchBusForAccount(user) : Promise.resolve(null),
        ]);
        if (!active) return;
        setDrivers(Array.isArray(driverRows) ? driverRows : []);
        setBuses(Array.isArray(busRows) ? busRows : []);
        setOwnBusId(mine?.id || null);
        setLoadError(null);
        setLoading(false);
        setRefreshing(false);
      } catch (err) {
        if (!active) return;
        setLoadError(err?.message || "Could not load the driver directory right now.");
        setLoading(false);
        setRefreshing(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [user, role, reloadKey]);

  useEffect(() => {
    if (!notice) return undefined;
    const id = setTimeout(() => setNotice(null), 9000);
    return () => clearTimeout(id);
  }, [notice]);

  const refreshData = useCallback((withSpinner = false) => {
    if (withSpinner) setRefreshing(true);
    setReloadKey((key) => key + 1);
  }, []);

  const retryLoad = () => {
    setLoading(true);
    setLoadError(null);
    refreshData();
  };

  const ownBus = useMemo(
    () => buses.find((bus) => bus.id === ownBusId) || null,
    [buses, ownBusId]
  );
  const ownDriverId = ownBus?.driver_id || ownBus?.driver?.id || null;

  const counts = useMemo(() => {
    const active = drivers.filter((driver) => driver.is_active).length;
    const unassigned = drivers.filter((driver) => !driverBuses(driver).length).length;
    return {
      all: drivers.length,
      active,
      inactive: drivers.length - active,
      unassigned,
    };
  }, [drivers]);

  const coveredBuses = buses.filter((bus) => bus.driver).length;
  const uncoveredBuses = buses.length - coveredBuses;
  const inactiveAssigned = buses.filter(
    (bus) => bus.driver && bus.driver.is_active === false
  ).length;

  const sortedDrivers = useMemo(
    () => sortDrivers(drivers, role, ownDriverId),
    [drivers, role, ownDriverId]
  );

  const filteredDrivers = useMemo(() => {
    return sortedDrivers.filter((driver) => {
      if (filter === "active" && !driver.is_active) return false;
      if (filter === "inactive" && driver.is_active) return false;
      if (filter === "unassigned" && driverBuses(driver).length) return false;
      return matchesQuery(driver, query);
    });
  }, [sortedDrivers, filter, query]);

  const emptyCopy = emptyDirectoryCopy({
    driverCount: drivers.length,
    counts,
    filter,
    query,
  });

  const openAdd = () => {
    modalSeqRef.current += 1;
    setFormModal({ mode: "create", driver: null, presetBusId: null, key: modalSeqRef.current });
  };

  const openEdit = (driver) => {
    modalSeqRef.current += 1;
    setFormModal({ mode: "edit", driver, presetBusId: null, key: modalSeqRef.current });
  };

  const openAssign = (busId) => setAssignBusId(busId);

  const closeForm = () => setFormModal(null);
  const closeAssign = () => setAssignBusId(null);

  const handleSaved = useCallback(
    (result) => {
      setFormModal(null);
      setAssignBusId(null);
      if (result) setNotice(result);
      refreshData();
    },
    [refreshData]
  );

  const handleDeleted = useCallback(
    (result) => {
      setDeleteTarget(null);
      if (result) setNotice(result);
      refreshData();
    },
    [refreshData]
  );

  const handleAddNewFromAssign = (busId) => {
    setAssignBusId(null);
    modalSeqRef.current += 1;
    setFormModal({ mode: "create", driver: null, presetBusId: busId, key: modalSeqRef.current });
  };

  const clearFilters = () => {
    setQuery("");
    setFilter("all");
  };

  const assignBus = buses.find((bus) => bus.id === assignBusId) || null;

  if (loading) {
    return (
      <AppShell>
        <div className={styles.page} aria-busy="true">
          <span className="sr-only">Loading drivers and bus assignments…</span>
          <div className={`skeleton ${styles.skeletonTitle}`} />
          <div className={styles.skeletonKpis}>
            <div className={`skeleton ${styles.skeletonKpi}`} />
            <div className={`skeleton ${styles.skeletonKpi}`} />
            <div className={`skeleton ${styles.skeletonKpi}`} />
            <div className={`skeleton ${styles.skeletonKpi}`} />
          </div>
          <div className={styles.layout}>
            <div className={`skeleton ${styles.skeletonDirectory}`} />
            <div className={`skeleton ${styles.skeletonRoster}`} />
          </div>
        </div>
      </AppShell>
    );
  }

  if (loadError) {
    return (
      <AppShell>
        <div className={`card ${styles.fatalCard}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/illustrations/no-signal.svg" alt="" width="240" height="180" />
          <h1>Driver directory didn&apos;t load</h1>
          <p>{loadError}</p>
          <div className={styles.fatalActions}>
            <button type="button" className="btn btn-primary" onClick={retryLoad}>
              Try again
            </button>
          </div>
        </div>
      </AppShell>
    );
  }

  const pageSub =
    role === "admin"
      ? "Keep driver contacts current and make sure every AIET bus has a fixed driver — bus logins stay untouched."
      : "Update driver details or assign a replacement to your bus. Only the transport office can move drivers between other buses.";

  const needsDriverSub =
    buses.length === 0
      ? "No buses in the fleet yet"
      : uncoveredBuses
        ? `${uncoveredBuses} ${uncoveredBuses === 1 ? "bus is" : "buses are"} waiting for a driver`
        : "Every bus has a fixed driver";

  const coveredSub =
    buses.length === 0
      ? "Add buses to the fleet first"
      : inactiveAssigned
        ? `${inactiveAssigned} assigned ${inactiveAssigned === 1 ? "driver is" : "drivers are"} inactive`
        : uncoveredBuses
          ? `${uncoveredBuses} ${uncoveredBuses === 1 ? "bus still needs" : "buses still need"} a fixed driver`
          : "Fixed driver assigned to every covered bus";

  return (
    <AppShell>
      <div className={styles.page}>
        <header className={styles.pageHead}>
          <div>
            <h1 className={styles.pageTitle}>Drivers</h1>
            <p className={styles.pageSub}>{pageSub}</p>
          </div>
          <div className={styles.headActions}>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => refreshData(true)}
              disabled={refreshing}
            >
              <RefreshCw size={15} aria-hidden="true" />
              {refreshing ? "Refreshing…" : "Refresh"}
            </button>
            <button type="button" className="btn btn-primary" onClick={openAdd}>
              <UserPlus size={16} aria-hidden="true" />
              Add driver
            </button>
          </div>
        </header>

        {notice ? (
          <div
            className={`alert alert-${notice.tone}`}
            role={notice.tone === "warning" ? "alert" : "status"}
          >
            {notice.tone === "warning" ? (
              <TriangleAlert size={17} aria-hidden="true" />
            ) : (
              <CheckCircle2 size={17} aria-hidden="true" />
            )}
            <div className={styles.noticeBody}>
              <span>{notice.text}</span>
            </div>
            <button
              type="button"
              className={styles.noticeClose}
              onClick={() => setNotice(null)}
              aria-label="Dismiss message"
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        ) : null}

        {role === "bus" ? (
          <div className="alert alert-info">
            <ShieldCheck size={17} aria-hidden="true" />
            <span>
              {ownBus ? (
                <>
                  Your account can edit driver details and change the fixed driver on{" "}
                  <span className={styles.inlineStrong}>{ownBus.bus_number}</span>. Only the
                  transport office can move drivers between other buses.
                </>
              ) : (
                <>
                  No bus is linked to this account yet, so bus assignments are read-only. You can
                  still keep driver details up to date.
                </>
              )}
            </span>
          </div>
        ) : null}

        <section className={styles.kpiRow} aria-label="Driver summary">
          <Kpi
            tone="kpiActive"
            icon={<UserCheck size={20} />}
            value={counts.active}
            label="Active drivers"
            sub={`${counts.all} ${counts.all === 1 ? "driver" : "drivers"} on record`}
          />
          <Kpi
            tone="kpiCovered"
            icon={<BusFront size={20} />}
            value={`${coveredBuses}/${buses.length}`}
            label="Buses covered"
            sub={coveredSub}
          />
          <Kpi
            tone={uncoveredBuses ? "kpiNeeds" : "kpiOk"}
            icon={
              uncoveredBuses ? <TriangleAlert size={20} /> : <CircleCheck size={20} />
            }
            value={uncoveredBuses}
            label="Needs a driver"
            sub={needsDriverSub}
          />
          <Kpi
            icon={<UserMinus size={20} />}
            value={counts.inactive}
            label="Inactive drivers"
            sub={counts.inactive ? "Not currently driving" : "Everyone is marked active"}
          />
        </section>

        <div className={styles.layout}>
          <section className={`card ${styles.directory}`} aria-label="Driver directory">
            <div className={styles.directoryHead}>
              <div>
                <h2 className={styles.sectionTitle}>Driver directory</h2>
                <p className={styles.sectionSub}>
                  Search by name, phone, licence or bus. Edits update every map and call button
                  instantly.
                </p>
              </div>
              <span className={styles.countPill}>
                {filteredDrivers.length} of {drivers.length}
              </span>
            </div>

            <div className={styles.directoryTools}>
              <label className="sr-only" htmlFor="driver-search">
                Search drivers
              </label>
              <div className={`input-wrap has-icon has-trailing ${styles.searchWrap}`}>
                <Search className="input-icon" size={18} aria-hidden="true" />
                <input
                  id="driver-search"
                  className="input"
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search name, phone, licence or bus"
                  autoComplete="off"
                />
                {query ? (
                  <button
                    type="button"
                    className="input-trailing"
                    onClick={() => setQuery("")}
                    aria-label="Clear search"
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                ) : null}
              </div>

              <div className={styles.filters} role="group" aria-label="Filter drivers">
                {FILTERS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={styles.filterChip}
                    aria-pressed={filter === item.id}
                    onClick={() => setFilter(item.id)}
                  >
                    {item.label}
                    <span className={styles.filterCount}>{counts[item.id]}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className={styles.driverList}>
              {filteredDrivers.length ? (
                <div className={styles.driverGrid}>
                  {filteredDrivers.map((driver) => {
                    const assigned = driverBuses(driver);
                    const isOwnDriver = role === "bus" && driver.id === ownDriverId;
                    return (
                      <article
                        key={driver.id}
                        className={`${styles.driverCard} ${
                          driver.is_active ? "" : styles.driverCardInactive
                        }`}
                        aria-label={`Driver ${driver.full_name}`}
                      >
                        <div className={styles.driverTop}>
                          <Avatar
                            name={driver.full_name}
                            photoUrl={driver.photo_url}
                            size="lg"
                          />
                          <div className={styles.driverHeading}>
                            <div className={styles.nameRow}>
                              <h3 className={styles.driverName}>{driver.full_name}</h3>
                              {isOwnDriver ? (
                                <span className="badge badge-blue">Your driver</span>
                              ) : null}
                            </div>
                            <div className={styles.driverBadges}>
                              <StatusBadge active={driver.is_active} />
                              {assigned.length > 1 ? (
                                <span className="badge badge-amber">
                                  On {assigned.length} buses
                                </span>
                              ) : null}
                            </div>
                          </div>
                          <div className={styles.driverActions}>
                            <button
                              type="button"
                              className="icon-btn"
                              onClick={() => openEdit(driver)}
                              aria-label={`Edit ${driver.full_name}`}
                              title="Edit driver"
                            >
                              <Pencil size={16} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              className={`icon-btn ${styles.deleteBtn}`}
                              onClick={() => setDeleteTarget(driver)}
                              aria-label={`Remove ${driver.full_name}`}
                              title="Remove driver"
                            >
                              <Trash2 size={16} aria-hidden="true" />
                            </button>
                          </div>
                        </div>

                        <div className={styles.driverMeta}>
                          <div className={styles.metaRow}>
                            <Phone size={15} aria-hidden="true" />
                            <a
                              href={telHref(driver.phone)}
                              className={styles.phoneLink}
                              aria-label={`Call ${driver.full_name} at ${prettyPhone(driver.phone)}`}
                            >
                              {prettyPhone(driver.phone)}
                            </a>
                          </div>
                          <div className={styles.metaRow}>
                            <IdCard size={15} aria-hidden="true" />
                            <span className={driver.license_number ? "" : styles.metaMuted}>
                              {driver.license_number || "Licence not on file"}
                            </span>
                          </div>
                        </div>

                        <div className={styles.driverBuses}>
                          <span className={styles.fixedLabel}>Fixed bus</span>
                          {assigned.length ? (
                            <div className={styles.busChips}>
                              {assigned.map((bus) => (
                                <span
                                  key={bus.id}
                                  className={styles.busChip}
                                  title={bus.route_label || undefined}
                                >
                                  {bus.bus_number}
                                  {bus.id === ownBusId ? (
                                    <em className={styles.busChipOwn}>Your bus</em>
                                  ) : null}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className={styles.noBus}>No bus assigned</span>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <div className={`empty-state compact ${styles.directoryEmpty}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={emptyCopy.illustration} alt="" width="220" height="160" />
                  <h3>{emptyCopy.title}</h3>
                  <p>{emptyCopy.body}</p>
                  {emptyCopy.action === "add" ? (
                    <button type="button" className="btn btn-primary btn-sm" onClick={openAdd}>
                      <UserPlus size={15} aria-hidden="true" />
                      Add driver
                    </button>
                  ) : (
                    <button type="button" className="btn btn-outline btn-sm" onClick={clearFilters}>
                      Clear search & filters
                    </button>
                  )}
                </div>
              )}
            </div>
          </section>

          <aside className={`card ${styles.roster}`} aria-label="Bus roster">
            <div className={styles.rosterHead}>
              <div>
                <h2 className={styles.sectionTitle}>Bus roster</h2>
                <p className={styles.sectionSub}>
                  {role === "admin"
                    ? "The fixed driver on each AIET bus. Change one when a driver is replaced."
                    : "Your bus is highlighted. Other rows are read-only for your account."}
                </p>
              </div>
              <span className={styles.countPill}>
                {buses.length} {buses.length === 1 ? "bus" : "buses"}
              </span>
            </div>

            {buses.length ? (
              <ul className={styles.rosterList}>
                {buses.map((bus) => {
                  const driver = bus.driver || null;
                  const isOwnBus = bus.id === ownBusId;
                  const canManage = role === "admin" || isOwnBus;
                  return (
                    <li
                      key={bus.id}
                      className={`${styles.rosterRow} ${isOwnBus ? styles.rosterRowOwn : ""}`}
                    >
                      <span className={styles.rosterIcon} aria-hidden="true">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src="/openmoji/1F68C.svg" alt="" width="20" height="20" />
                      </span>
                      <div className={styles.rosterMain}>
                        <div className={styles.rosterTitle}>
                          <strong>{bus.bus_number}</strong>
                          {isOwnBus ? <em className={styles.youTag}>YOUR BUS</em> : null}
                          {driver && driver.is_active === false ? (
                            <span className="badge badge-amber">Inactive driver</span>
                          ) : null}
                        </div>
                        <div className={styles.rosterRoute}>
                          {bus.route_label || bus.route_name}
                        </div>
                        <div className={styles.rosterDriver}>
                          {driver ? (
                            <>
                              <Avatar
                                name={driver.full_name}
                                photoUrl={driver.photo_url}
                                size="sm"
                              />
                              <span>{driver.full_name}</span>
                            </>
                          ) : (
                            <span className={styles.rosterNeeds}>Needs a driver</span>
                          )}
                        </div>
                      </div>
                      {canManage ? (
                        <button
                          type="button"
                          className={`btn ${driver ? "btn-outline" : "btn-primary"} btn-sm ${
                            styles.rosterBtn
                          }`}
                          onClick={() => openAssign(bus.id)}
                          aria-label={`${
                            driver ? "Change the fixed driver on" : "Assign a driver to"
                          } ${bus.bus_number}`}
                        >
                          {driver ? "Change" : "Assign"}
                        </button>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="empty-state compact">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/illustrations/route-planning.svg" alt="" width="220" height="160" />
                <h3>No buses in the fleet yet</h3>
                <p>Buses added to the fleet will appear here with their fixed driver.</p>
              </div>
            )}
          </aside>
        </div>
      </div>

      {formModal ? (
        <DriverFormModal
          key={formModal.key}
          mode={formModal.mode}
          driver={formModal.driver}
          buses={buses}
          role={role}
          ownBusId={ownBusId}
          presetBusId={formModal.presetBusId}
          onClose={closeForm}
          onSaved={handleSaved}
        />
      ) : null}

      {assignBus ? (
        <AssignDriverModal
          key={assignBus.id}
          bus={assignBus}
          drivers={drivers}
          buses={buses}
          role={role}
          ownBusId={ownBusId}
          onClose={closeAssign}
          onAssigned={handleSaved}
          onAddNew={() => handleAddNewFromAssign(assignBus.id)}
        />
      ) : null}

      {deleteTarget ? (
        <DeleteDriverModal
          key={deleteTarget.id}
          driver={deleteTarget}
          onClose={() => setDeleteTarget(null)}
          onDeleted={handleDeleted}
        />
      ) : null}
    </AppShell>
  );
}
